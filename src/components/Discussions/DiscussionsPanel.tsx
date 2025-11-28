import { useEffect, useState } from 'react';
import { apiService } from '../../utils/api';
import { Course, Discussion } from '../../types';

const DiscussionsPanel = () => {
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [discussions, setDiscussions] = useState<Discussion[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingDiscussions, setLoadingDiscussions] = useState(false);
  const [formState, setFormState] = useState({ title: '', content: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    const loadCourses = async () => {
      try {
        const data = await apiService.getCourses();
        setCourses(data);
        if (data.length && !selectedCourseId) {
          setSelectedCourseId(data[0].id);
        }
      } catch (err: any) {
        setError(err.message || 'Failed to load courses');
      } finally {
        setLoadingCourses(false);
      }
    };
    loadCourses();
  }, []);

  useEffect(() => {
    if (!selectedCourseId) return;
    const loadDiscussions = async () => {
      setLoadingDiscussions(true);
      setError('');
      try {
        const data = await apiService.getDiscussions(selectedCourseId);
        setDiscussions(data);
      } catch (err: any) {
        setError(err.message || 'Failed to load discussions');
      } finally {
        setLoadingDiscussions(false);
      }
    };
    loadDiscussions();
  }, [selectedCourseId]);

  const handleCreateDiscussion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !formState.title.trim() || !formState.content.trim()) return;

    try {
      setError('');
      setSuccess('');
      await apiService.createDiscussion({
        title: formState.title,
        content: formState.content,
        course_id: selectedCourseId,
      });
      setFormState({ title: '', content: '' });
      setSuccess('Discussion created successfully.');
      const data = await apiService.getDiscussions(selectedCourseId);
      setDiscussions(data);
    } catch (err: any) {
      setError(err.message || 'Failed to create discussion');
    }
  };

  if (loadingCourses) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-600">Loading courses...</p>
      </div>
    );
  }

  if (!courses.length) {
    return (
      <div className="text-center py-12">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">No courses available</h2>
        <p className="text-gray-600">Create a course first to start a discussion.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Course Discussions</h2>
          <p className="text-gray-600">Collaborate with classmates and instructors.</p>
        </div>

        <select
          className="border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-purple-500"
          value={selectedCourseId}
          onChange={(e) => setSelectedCourseId(e.target.value)}
        >
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.title}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>
      )}
      {success && (
        <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-green-700 text-sm">{success}</div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={handleCreateDiscussion} className="bg-white p-6 rounded-xl shadow-sm space-y-4 border border-gray-100">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Discussion Title</label>
            <input
              type="text"
              value={formState.title}
              onChange={(e) => setFormState((prev) => ({ ...prev, title: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-purple-500"
              placeholder="Enter a topic..."
              required
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Question / Comment</label>
            <textarea
              value={formState.content}
              onChange={(e) => setFormState((prev) => ({ ...prev, content: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-purple-500 min-h-[120px]"
              placeholder="Share your thoughts..."
              required
            />
          </div>
          <button
            type="submit"
            className="w-full bg-purple-600 text-white py-2 rounded-lg font-semibold hover:bg-purple-700 transition"
          >
            Start Discussion
          </button>
        </form>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Threads</h3>
          {loadingDiscussions ? (
            <p className="text-gray-500">Loading discussions...</p>
          ) : discussions.length ? (
            <div className="space-y-4 max-h-[480px] overflow-y-auto pr-2">
              {discussions.map((discussion) => (
                <div key={discussion.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-base font-semibold text-gray-900">{discussion.title}</h4>
                    <span className="text-xs text-gray-500">
                      {new Date(discussion.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 mb-3">{discussion.content}</p>

                  <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                    {discussion.replies && discussion.replies.length > 0 ? (
                      discussion.replies.map((reply) => (
                        <div key={reply.id} className="text-sm text-gray-700">
                          <span className="font-semibold text-gray-900">
                            {reply.author.first_name} {reply.author.last_name}
                          </span>
                          : {reply.content}
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-gray-500">No replies yet.</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500">No discussions yet for this course.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default DiscussionsPanel;

