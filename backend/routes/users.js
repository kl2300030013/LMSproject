import express from 'express';
import { body, validationResult } from 'express-validator';
import { authenticate } from '../middleware/auth.js';
import { supabase } from '../config/database.js';
import { pool as mysqlPool } from '../config/mysql.js';
import { memoryCourses, memoryCertificates } from '../config/memory.js';

const router = express.Router();

const useMySQL = !!mysqlPool;
const useSupabase = !!supabase && !useMySQL;
const useMemoryStore = !useMySQL && !useSupabase;

const buildMemoryProfile = (req) => {
  const enrolledCourseIds = new Set();
  memoryCourses.forEach((course) => {
    course.enrollments.forEach((enrollment) => {
      if (enrollment.user_id === req.user.id) {
        enrolledCourseIds.add(course.id);
      }
    });
  });
  return {
    id: req.user.id,
    email: 'you@example.com',
    first_name: 'You',
    last_name: '',
    role: req.user.role,
    enrollments: Array.from(enrolledCourseIds).map((id) => ({ course: memoryCourses.find((c) => c.id === id) })),
  };
};

router.get('/profile', authenticate, async (req, res) => {
  try {
    if (useMemoryStore) {
      return res.json({ success: true, data: buildMemoryProfile(req) });
    }

    if (useMySQL) {
      const [users] = await mysqlPool.execute(
        'SELECT id, email, first_name, last_name, role, created_at, last_login FROM users WHERE id = ? LIMIT 1',
        [req.user.id]
      );
      const user = users[0];
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }
      const [enrollments] = await mysqlPool.execute(
        `SELECT c.id, c.title, c.category, c.level
         FROM course_enrollments ce
         INNER JOIN courses c ON c.id = ce.course_id
         WHERE ce.user_id = ? AND ce.status = 'active'`,
        [req.user.id]
      );
      return res.json({
        success: true,
        data: {
          ...user,
          enrollments: enrollments.map((course) => ({ course })),
        },
      });
    }

    if (useSupabase) {
      const { data: user, error } = await supabase
        .from('users')
        .select(`
          id, email, first_name, last_name, role, created_at, last_login,
          enrollments:course_enrollments(
            course:courses(id, title, category, level)
          )
        `)
        .eq('id', req.user.id)
        .single();

      if (error) {
        return res.status(500).json({ success: false, message: 'Error fetching profile', error: error.message });
      }
      return res.json({ success: true, data: user });
    }

    return res.status(500).json({ success: false, message: 'Database not configured' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

router.put(
  '/profile',
  authenticate,
  [
    body('firstName').optional().isLength({ min: 1 }).trim(),
    body('lastName').optional().isLength({ min: 1 }).trim(),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: 'Validation failed', errors: errors.array() });
      }

      const { firstName, lastName } = req.body;
      if (!firstName && !lastName) {
        return res.status(400).json({ success: false, message: 'Nothing to update' });
      }

      if (useMemoryStore) {
        req.user.first_name = firstName || req.user.first_name;
        req.user.last_name = lastName || req.user.last_name;
        return res.json({ success: true, message: 'Profile updated', data: buildMemoryProfile(req) });
      }

      if (useMySQL) {
        await mysqlPool.execute(
          'UPDATE users SET first_name = COALESCE(?, first_name), last_name = COALESCE(?, last_name) WHERE id = ?',
          [firstName || null, lastName || null, req.user.id]
        );
        const [rows] = await mysqlPool.execute(
          'SELECT id, email, first_name, last_name, role, created_at, last_login FROM users WHERE id = ? LIMIT 1',
          [req.user.id]
        );
        return res.json({ success: true, message: 'Profile updated', data: rows[0] });
      }

      if (useSupabase) {
        const { data, error } = await supabase
          .from('users')
          .update({
            first_name: firstName,
            last_name: lastName,
          })
          .eq('id', req.user.id)
          .select('id, email, first_name, last_name, role, created_at, last_login')
          .single();
        if (error) {
          return res.status(500).json({ success: false, message: 'Error updating profile', error: error.message });
        }
        return res.json({ success: true, message: 'Profile updated', data });
      }

      return res.status(500).json({ success: false, message: 'Database not configured' });
    } catch (error) {
      res.status(500).json({ success: false, message: 'Server error', error: error.message });
    }
  }
);

router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const isSelf = req.user.id === id;
    const isAdmin = req.user.role === 'admin';
    if (!isSelf && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Access denied. You can only view your own profile.' });
    }

    if (useMemoryStore) {
      return res.json({
        success: true,
        data: {
          id,
          email: isSelf ? 'you@example.com' : 'user@example.com',
          first_name: isSelf ? 'You' : 'User',
          last_name: '',
          role: req.user.role,
        },
      });
    }

    if (useMySQL) {
      const [rows] = await mysqlPool.execute(
        'SELECT id, email, first_name, last_name, role, created_at, last_login FROM users WHERE id = ? LIMIT 1',
        [id]
      );
      const user = rows[0];
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }
      return res.json({ success: true, data: user });
    }

    if (useSupabase) {
      const { data: user, error } = await supabase
        .from('users')
        .select('id, email, first_name, last_name, role, created_at, last_login')
        .eq('id', id)
        .single();

      if (error) {
        return res.status(500).json({ success: false, message: 'Error fetching user', error: error.message });
      }
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }
      return res.json({ success: true, data: user });
    }

    return res.status(500).json({ success: false, message: 'Database not configured' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

router.get('/dashboard', authenticate, async (req, res) => {
  try {
    const userId = req.user.id;
    const userRole = req.user.role;
    let stats = {};

    if (userRole === 'student') {
      if (useMemoryStore) {
        let enrolled = 0;
        memoryCourses.forEach((course) => {
          if (course.enrollments.some((enrollment) => enrollment.user_id === userId)) {
            enrolled += 1;
          }
        });
        stats = {
          enrolledCourses: enrolled,
          submittedAssignments: 0,
          certificatesEarned: memoryCertificates.filter((cert) => cert.user_id === userId).length,
        };
      } else if (useMySQL) {
        const [[enrollments]] = await mysqlPool.execute(
          'SELECT COUNT(*) as count FROM course_enrollments WHERE user_id = ? AND status = \'active\'',
          [userId]
        );
        const [[submissions]] = await mysqlPool.execute(
          'SELECT COUNT(*) as count FROM assignment_submissions WHERE student_id = ?',
          [userId]
        );
        const [[certificates]] = await mysqlPool.execute(
          'SELECT COUNT(*) as count FROM certificates WHERE user_id = ?',
          [userId]
        );
        stats = {
          enrolledCourses: Number(enrollments?.count || 0),
          submittedAssignments: Number(submissions?.count || 0),
          certificatesEarned: Number(certificates?.count || 0),
        };
      } else if (useSupabase) {
        const { data: enrollments } = await supabase.from('course_enrollments').select('id').eq('user_id', userId);
        const { data: submissions } = await supabase.from('assignment_submissions').select('id').eq('student_id', userId);
        const { data: certificates } = await supabase.from('certificates').select('id').eq('user_id', userId);
        stats = {
          enrolledCourses: enrollments?.length || 0,
          submittedAssignments: submissions?.length || 0,
          certificatesEarned: certificates?.length || 0,
        };
      }
    } else if (userRole === 'instructor') {
      if (useMemoryStore) {
        stats = {
          coursesCreated: memoryCourses.filter((c) => c.instructor.id === req.user.id).length,
          assignmentsCreated: 0,
          totalStudents: 0,
        };
      } else if (useMySQL) {
        const [[courses]] = await mysqlPool.execute(
          'SELECT COUNT(*) as count FROM courses WHERE instructor_id = ?',
          [userId]
        );
        const [[assignments]] = await mysqlPool.execute(
          'SELECT COUNT(*) as count FROM assignments WHERE created_by = ?',
          [userId]
        );
        const [[students]] = await mysqlPool.execute(
          `SELECT COUNT(*) as count
           FROM course_enrollments ce
           INNER JOIN courses c ON c.id = ce.course_id
           WHERE c.instructor_id = ?`,
          [userId]
        );
        stats = {
          coursesCreated: Number(courses?.count || 0),
          assignmentsCreated: Number(assignments?.count || 0),
          totalStudents: Number(students?.count || 0),
        };
      } else if (useSupabase) {
        const { data: courses } = await supabase.from('courses').select('id').eq('instructor_id', userId);
        const { data: assignments } = await supabase.from('assignments').select('id').eq('created_by', userId);
        const { data: enrollments } = await supabase
          .from('course_enrollments')
          .select('id')
          .in('course_id', courses?.map((c) => c.id) || []);
        stats = {
          coursesCreated: courses?.length || 0,
          assignmentsCreated: assignments?.length || 0,
          totalStudents: enrollments?.length || 0,
        };
      }
    } else if (userRole === 'admin') {
      if (useMemoryStore) {
        stats = {
          totalUsers: 1,
          activeCourses: memoryCourses.length,
          certificatesIssued: memoryCertificates.length,
        };
      } else if (useMySQL) {
        const [[users]] = await mysqlPool.execute('SELECT COUNT(*) as count FROM users WHERE is_active = 1');
        const [[courses]] = await mysqlPool.execute('SELECT COUNT(*) as count FROM courses WHERE is_active = 1');
        const [[certs]] = await mysqlPool.execute('SELECT COUNT(*) as count FROM certificates');
        stats = {
          totalUsers: Number(users?.count || 0),
          activeCourses: Number(courses?.count || 0),
          certificatesIssued: Number(certs?.count || 0),
        };
      } else if (useSupabase) {
        const { data: users } = await supabase.from('users').select('id').eq('is_active', true);
        const { data: courses } = await supabase.from('courses').select('id').eq('is_active', true);
        const { data: certs } = await supabase.from('certificates').select('id');
        stats = {
          totalUsers: users?.length || 0,
          activeCourses: courses?.length || 0,
          certificatesIssued: certs?.length || 0,
        };
      }
    }

    return res.json({ success: true, data: stats });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

export default router;