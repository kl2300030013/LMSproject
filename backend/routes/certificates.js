import express from 'express';
import { body, validationResult } from 'express-validator';
import crypto from 'crypto';
import { authenticate, authorize } from '../middleware/auth.js';
import { supabase } from '../config/database.js';
import { pool as mysqlPool } from '../config/mysql.js';
import { memoryCertificates, memoryCourses } from '../config/memory.js';

const router = express.Router();

const useMySQL = !!mysqlPool;
const useSupabase = !!supabase && !useMySQL;
const useMemoryStore = !useMySQL && !useSupabase;

const isPrivileged = (role) => role === 'admin' || role === 'instructor';

const formatCertificate = (raw) => ({
  id: raw.id,
  user_id: raw.user_id,
  course_id: raw.course_id,
  issued_at: raw.issued_at,
  user: raw.user_id
    ? {
        id: raw.user_id,
        first_name: raw.user_first_name,
        last_name: raw.user_last_name,
        email: raw.user_email,
      }
    : null,
  course: raw.course_id
    ? {
        id: raw.course_id,
        title: raw.course_title,
        category: raw.course_category,
      }
    : null,
});

router.get('/', authenticate, async (req, res) => {
  try {
    const allowAll = isPrivileged(req.user.role);
    const requestedUserId = allowAll && req.query.userId ? req.query.userId : req.user.id;
    const courseId = req.query.courseId;

    if (useMemoryStore) {
      let data = memoryCertificates;
      if (!allowAll || req.query.userId) {
        data = data.filter((cert) => cert.user_id === requestedUserId);
      }
      if (courseId) {
        data = data.filter((cert) => cert.course_id === courseId);
      }
      return res.json({ success: true, data });
    }

    if (useMySQL) {
      let sql = `
        SELECT 
          cert.id,
          cert.user_id,
          cert.course_id,
          cert.issued_at,
          u.first_name AS user_first_name,
          u.last_name AS user_last_name,
          u.email AS user_email,
          c.title AS course_title,
          c.category AS course_category,
          c.instructor_id
        FROM certificates cert
        LEFT JOIN users u ON u.id = cert.user_id
        LEFT JOIN courses c ON c.id = cert.course_id
      `;
      const conditions = [];
      const params = [];

      if (!allowAll) {
        conditions.push('cert.user_id = ?');
        params.push(req.user.id);
      } else if (requestedUserId) {
        conditions.push('cert.user_id = ?');
        params.push(requestedUserId);
      } else if (req.user.role === 'instructor') {
        conditions.push('c.instructor_id = ?');
        params.push(req.user.id);
      }

      if (courseId) {
        conditions.push('cert.course_id = ?');
        params.push(courseId);
      }

      if (conditions.length) {
        sql += ` WHERE ${conditions.join(' AND ')}`;
      }

      sql += ' ORDER BY cert.issued_at DESC';
      const [rows] = await mysqlPool.execute(sql, params);
      return res.json({
        success: true,
        data: rows.map(formatCertificate),
      });
    }

    if (useSupabase) {
      let query = supabase.from('certificates').select(`
        *,
        user:users!certificates_user_id_fkey (id, first_name, last_name, email),
        course:courses!certificates_course_id_fkey (id, title, category, instructor_id)
      `);

      if (!allowAll) {
        query = query.eq('user_id', req.user.id);
      } else if (requestedUserId) {
        query = query.eq('user_id', requestedUserId);
      } else if (req.user.role === 'instructor') {
        const { data: instructorCourses } = await supabase
          .from('courses')
          .select('id')
          .eq('instructor_id', req.user.id);
        const courseIds = instructorCourses?.map((c) => c.id) || [];
        if (!courseIds.length) {
          return res.json({ success: true, data: [] });
        }
        query = query.in('course_id', courseIds);
      }

      if (courseId) {
        query = query.eq('course_id', courseId);
      }

      const { data, error } = await query.order('issued_at', { ascending: false });
      if (error) {
        return res.status(500).json({ success: false, message: 'Error fetching certificates', error: error.message });
      }
      return res.json({ success: true, data });
    }

    return res.status(500).json({ success: false, message: 'Database not configured' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

router.post(
  '/',
  authenticate,
  authorize('instructor', 'admin'),
  [
    body('courseId').isString().notEmpty(),
    body('userId').optional().isString().notEmpty(),
    body('userEmail').optional().isEmail(),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: 'Validation failed', errors: errors.array() });
      }

      const { courseId, userId, userEmail } = req.body;
      if (!userId && !userEmail) {
        return res.status(400).json({ success: false, message: 'userId or userEmail is required' });
      }

      if (useMemoryStore) {
        const course = memoryCourses.find((c) => c.id === courseId);
        if (!course) {
          return res.status(404).json({ success: false, message: 'Course not found' });
        }
        if (req.user.role === 'instructor' && course.instructor.id !== req.user.id) {
          return res.status(403).json({ success: false, message: 'You can only certify your own courses' });
        }
        const id = `cert-${memoryCertificates.length + 1}`;
        const newCert = {
          id,
          user_id: userId || userEmail,
          course_id: courseId,
          issued_at: new Date().toISOString(),
        };
        memoryCertificates.push(newCert);
        return res.status(201).json({ success: true, message: 'Certificate issued', data: newCert });
      }

      if (useMySQL) {
        let targetUserId = userId;
        if (!targetUserId) {
          const [userRows] = await mysqlPool.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [userEmail]);
          if (!userRows.length) {
            return res.status(404).json({ success: false, message: 'User not found' });
          }
          targetUserId = userRows[0].id;
        }

        const [courseRows] = await mysqlPool.execute(
          'SELECT id, instructor_id FROM courses WHERE id = ? AND is_active = 1 LIMIT 1',
          [courseId]
        );
        const course = courseRows[0];
        if (!course) {
          return res.status(404).json({ success: false, message: 'Course not found' });
        }
        if (req.user.role === 'instructor' && course.instructor_id !== req.user.id) {
          return res.status(403).json({ success: false, message: 'You can only certify your own courses' });
        }

        const [existingRows] = await mysqlPool.execute(
          'SELECT id FROM certificates WHERE user_id = ? AND course_id = ? LIMIT 1',
          [targetUserId, courseId]
        );
        if (existingRows.length) {
          return res.status(400).json({ success: false, message: 'Certificate already issued for this course' });
        }

        const id = crypto.randomUUID();
        await mysqlPool.execute(
          'INSERT INTO certificates (id, user_id, course_id, issued_at) VALUES (?, ?, ?, NOW())',
          [id, targetUserId, courseId]
        );
        const [createdRows] = await mysqlPool.execute(
          `SELECT cert.id, cert.user_id, cert.course_id, cert.issued_at,
                  u.first_name AS user_first_name, u.last_name AS user_last_name, u.email AS user_email,
                  c.title AS course_title, c.category AS course_category
           FROM certificates cert
           LEFT JOIN users u ON u.id = cert.user_id
           LEFT JOIN courses c ON c.id = cert.course_id
           WHERE cert.id = ? LIMIT 1`,
          [id]
        );
        return res.status(201).json({ success: true, message: 'Certificate issued', data: formatCertificate(createdRows[0]) });
      }

      if (useSupabase) {
        let targetUserId = userId;
        if (!targetUserId) {
          const { data: userRecord, error: userError } = await supabase
            .from('users')
            .select('id')
            .eq('email', userEmail)
            .single();
          if (userError || !userRecord) {
            return res.status(404).json({ success: false, message: 'User not found' });
          }
          targetUserId = userRecord.id;
        }

        const { data: course, error: courseError } = await supabase
          .from('courses')
          .select('id, instructor_id')
          .eq('id', courseId)
          .eq('is_active', true)
          .single();
        if (courseError || !course) {
          return res.status(404).json({ success: false, message: 'Course not found' });
        }
        if (req.user.role === 'instructor' && course.instructor_id !== req.user.id) {
          return res.status(403).json({ success: false, message: 'You can only certify your own courses' });
        }

        const { data: existing } = await supabase
          .from('certificates')
          .select('id')
          .eq('course_id', courseId)
          .eq('user_id', targetUserId)
          .single();
        if (existing) {
          return res.status(400).json({ success: false, message: 'Certificate already issued for this course' });
        }

        const { data, error } = await supabase
          .from('certificates')
          .insert([{ user_id: targetUserId, course_id: courseId }])
          .select(`
            *,
            user:users!certificates_user_id_fkey (id, first_name, last_name, email),
            course:courses!certificates_course_id_fkey (id, title, category)
          `)
          .single();

        if (error) {
          return res.status(500).json({ success: false, message: 'Error issuing certificate', error: error.message });
        }
        return res.status(201).json({ success: true, message: 'Certificate issued', data });
      }

      return res.status(500).json({ success: false, message: 'Database not configured' });
    } catch (error) {
      console.error(error);
      res.status(500).json({ success: false, message: 'Server error', error: error.message });
    }
  }
);

router.delete('/:certificateId', authenticate, authorize('instructor', 'admin'), async (req, res) => {
  try {
    const { certificateId } = req.params;

    if (useMemoryStore) {
      const index = memoryCertificates.findIndex((cert) => cert.id === certificateId);
      if (index === -1) {
        return res.status(404).json({ success: false, message: 'Certificate not found' });
      }
      memoryCertificates.splice(index, 1);
      return res.json({ success: true, message: 'Certificate revoked' });
    }

    if (useMySQL) {
      const [rows] = await mysqlPool.execute(
        `SELECT cert.id, c.instructor_id
         FROM certificates cert
         LEFT JOIN courses c ON c.id = cert.course_id
         WHERE cert.id = ? LIMIT 1`,
        [certificateId]
      );
      const cert = rows[0];
      if (!cert) {
        return res.status(404).json({ success: false, message: 'Certificate not found' });
      }
      if (req.user.role === 'instructor' && cert.instructor_id !== req.user.id) {
        return res.status(403).json({ success: false, message: 'You can only revoke certificates for your courses' });
      }
      await mysqlPool.execute('DELETE FROM certificates WHERE id = ?', [certificateId]);
      return res.json({ success: true, message: 'Certificate revoked' });
    }

    if (useSupabase) {
      const { data: cert, error: lookupError } = await supabase
        .from('certificates')
        .select('id, course:courses!certificates_course_id_fkey (instructor_id)')
        .eq('id', certificateId)
        .single();
      if (lookupError || !cert) {
        return res.status(404).json({ success: false, message: 'Certificate not found' });
      }
      if (req.user.role === 'instructor' && cert.course?.instructor_id !== req.user.id) {
        return res.status(403).json({ success: false, message: 'You can only revoke certificates for your courses' });
      }
      const { error } = await supabase.from('certificates').delete().eq('id', certificateId);
      if (error) {
        return res.status(500).json({ success: false, message: 'Error revoking certificate', error: error.message });
      }
      return res.json({ success: true, message: 'Certificate revoked' });
    }

    return res.status(500).json({ success: false, message: 'Database not configured' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

export default router;

