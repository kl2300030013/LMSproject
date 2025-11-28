import { useEffect, useState } from 'react';
import { apiService } from '../../utils/api';
import { useAuth } from '../../hooks/useAuth';

interface Profile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  enrollments?: { course: { id: string; title: string } }[];
}

const normalizeProfile = (raw: any): Profile => ({
  id: raw.id,
  email: raw.email,
  firstName: raw.first_name ?? raw.firstName ?? '',
  lastName: raw.last_name ?? raw.lastName ?? '',
  role: raw.role,
  enrollments: raw.enrollments,
});

const SettingsPanel = () => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [formState, setFormState] = useState({ firstName: '', lastName: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const data = await apiService.getUserProfile();
        const normalized = normalizeProfile(data);
        setProfile(normalized);
        setFormState({ firstName: normalized.firstName, lastName: normalized.lastName });
      } catch (err: any) {
        setError(err.message || 'Failed to load profile');
      } finally {
        setLoading(false);
      }
    };
    loadProfile();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.firstName.trim() && !formState.lastName.trim()) return;

    try {
      setSaving(true);
      setError('');
      setMessage('');
      const updated = await apiService.updateUserProfile({
        firstName: formState.firstName.trim(),
        lastName: formState.lastName.trim(),
      });
      const normalized = normalizeProfile(updated);
      setProfile(normalized);
      setMessage('Profile updated successfully.');
    } catch (err: any) {
      setError(err.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-600">Loading settings...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">Unable to load your account settings.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Account Settings</h2>
        <p className="text-gray-600">Manage your personal information and enrolled courses.</p>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}
      {message && (
        <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-green-700 text-sm">{message}</div>
      )}

      <div className="bg-white border border-gray-100 rounded-xl shadow-sm p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Profile</h3>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">First Name</label>
              <input
                type="text"
                className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-purple-500"
                value={formState.firstName}
                onChange={(e) => setFormState((prev) => ({ ...prev, firstName: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Last Name</label>
              <input
                type="text"
                className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-purple-500"
                value={formState.lastName}
                onChange={(e) => setFormState((prev) => ({ ...prev, lastName: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <div className="px-4 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-600">
                {profile.email}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
              <div className="px-4 py-2 border border-gray-200 rounded-lg bg-gray-50 capitalize text-gray-600">
                {profile.role}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="bg-purple-600 text-white px-6 py-2 rounded-lg font-semibold hover:bg-purple-700 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>

      {profile.enrollments && profile.enrollments.length > 0 && (
        <div className="bg-white border border-gray-100 rounded-xl shadow-sm p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Enrolled Courses</h3>
          <div className="grid md:grid-cols-2 gap-4">
            {profile.enrollments.map((enrollment) => (
              <div key={enrollment.course.id} className="border border-gray-200 rounded-lg p-4">
                <p className="text-sm text-gray-500 uppercase">Course</p>
                <p className="text-base font-semibold text-gray-900">{enrollment.course.title}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default SettingsPanel;





