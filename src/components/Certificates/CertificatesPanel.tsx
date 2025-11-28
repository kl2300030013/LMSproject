import { useEffect, useMemo, useState } from 'react';
import { apiService } from '../../utils/api';
import { Certificate, Course } from '../../types';
import { useAuth } from '../../hooks/useAuth';

const CertificatesPanel = () => {
  const { user } = useAuth();
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [filterCourseId, setFilterCourseId] = useState('');
  const [loading, setLoading] = useState(true);
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState({ courseId: '', userEmail: '' });

  const canIssue = user?.role === 'instructor' || user?.role === 'admin';

  const loadCertificates = async (courseId?: string) => {
    try {
      setError('');
      const data = await apiService.getCertificates(courseId ? { courseId } : undefined);
      setCertificates(data);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch certificates');
    }
  };

  useEffect(() => {
    const bootstrap = async () => {
      setLoading(true);
      try {
        const [courseData] = await Promise.all([apiService.getCourses()]);
        setCourses(courseData);
        if (courseData.length) {
          setForm((prev) => ({ ...prev, courseId: courseData[0].id }));
        }
        await loadCertificates();
      } finally {
        setLoading(false);
      }
    };
    bootstrap();
  }, []);

  useEffect(() => {
    loadCertificates(filterCourseId || undefined);
  }, [filterCourseId]);

  const handleIssueCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.courseId || !form.userEmail.trim()) return;

    try {
      setIssuing(true);
      setError('');
      setSuccess('');
      await apiService.issueCertificate({
        courseId: form.courseId,
        userEmail: form.userEmail.trim(),
      });
      setSuccess('Certificate issued successfully.');
      setForm((prev) => ({ ...prev, userEmail: '' }));
      await loadCertificates(filterCourseId || undefined);
    } catch (err: any) {
      setError(err.message || 'Failed to issue certificate');
    } finally {
      setIssuing(false);
    }
  };

  const handleRevoke = async (certificateId: string) => {
    if (!confirm('Revoke this certificate?')) return;
    try {
      await apiService.revokeCertificate(certificateId);
      await loadCertificates(filterCourseId || undefined);
    } catch (err: any) {
      setError(err.message || 'Failed to revoke certificate');
    }
  };

  const filteredCertificates = useMemo(() => {
    if (!filterCourseId) return certificates;
    return certificates.filter((cert) => cert.courseId === filterCourseId);
  }, [certificates, filterCourseId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-600">Loading certificates...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Certificates</h2>
          <p className="text-gray-600">Track achievements and issue new certificates.</p>
        </div>

        <select
          className="border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-purple-500"
          value={filterCourseId}
          onChange={(e) => setFilterCourseId(e.target.value)}
        >
          <option value="">All Courses</option>
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.title}
            </option>
          ))}
        </select>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}
      {success && (
        <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-green-700 text-sm">{success}</div>
      )}

      {canIssue && (
        <form
          onSubmit={handleIssueCertificate}
          className="bg-white border border-gray-100 rounded-xl shadow-sm p-6 space-y-4"
        >
          <h3 className="text-lg font-semibold text-gray-900">Issue Certificate</h3>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Course</label>
              <select
                className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-purple-500"
                value={form.courseId}
                onChange={(e) => setForm((prev) => ({ ...prev, courseId: e.target.value }))}
              >
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Student Email</label>
              <input
                type="email"
                required
                className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-purple-500"
                placeholder="student@example.com"
                value={form.userEmail}
                onChange={(e) => setForm((prev) => ({ ...prev, userEmail: e.target.value }))}
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={issuing}
            className="bg-purple-600 text-white px-6 py-2 rounded-lg font-semibold hover:bg-purple-700 disabled:opacity-60"
          >
            {issuing ? 'Issuing...' : 'Issue Certificate'}
          </button>
        </form>
      )}

      <div className="bg-white border border-gray-100 rounded-xl shadow-sm">
        <div className="p-6 border-b border-gray-100">
          <h3 className="text-lg font-semibold text-gray-900">
            {filterCourseId ? 'Certificates for selected course' : 'All certificates'}
          </h3>
          <p className="text-sm text-gray-500 mt-1">Total: {filteredCertificates.length}</p>
        </div>

        {filteredCertificates.length ? (
          <div className="divide-y divide-gray-100">
            {filteredCertificates.map((cert) => (
              <div key={cert.id} className="p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <p className="text-sm uppercase text-gray-500">Course</p>
                  <h4 className="text-lg font-semibold text-gray-900">{cert.course?.title || 'Unknown Course'}</h4>
                  <p className="text-sm text-gray-500">
                    Issued {new Date(cert.issuedAt).toLocaleDateString()}
                  </p>
                </div>
                <div>
                  <p className="text-sm uppercase text-gray-500">Recipient</p>
                  <h4 className="text-lg font-semibold text-gray-900">
                    {cert.user ? `${cert.user.firstName} ${cert.user.lastName}` : cert.userId}
                  </h4>
                  <p className="text-sm text-gray-500">{cert.user?.email}</p>
                </div>
                {canIssue && (
                  <button
                    onClick={() => handleRevoke(cert.id)}
                    className="text-sm font-semibold text-red-600 hover:text-red-700"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6 text-center text-gray-500">No certificates found.</div>
        )}
      </div>
    </div>
  );
};

export default CertificatesPanel;

