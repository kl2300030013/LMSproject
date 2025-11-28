import { Course, Assignment, Discussion, Certificate } from '../types';

const API_BASE = import.meta.env && (import.meta as any).env?.DEV
  ? 'http://localhost:3001/api'
  : '/api';

class ApiService {
  private normalizeCertificate(raw: any): Certificate {
    return {
      id: raw.id,
      courseId: raw.course_id || raw.courseId,
      userId: raw.user_id || raw.userId,
      issuedAt: raw.issued_at || raw.issuedAt,
      user: raw.user
        ? {
            id: raw.user.id,
            firstName: raw.user.first_name ?? raw.user.firstName,
            lastName: raw.user.last_name ?? raw.user.lastName,
            email: raw.user.email,
          }
        : undefined,
      course: raw.course
        ? {
            id: raw.course.id,
            title: raw.course.title,
            category: raw.course.category,
          }
        : undefined,
    };
  }

  private getHeaders(): HeadersInit {
    const token = localStorage.getItem('lms_token');
    return {
      'Content-Type': 'application/json',
      ...(token && { 'Authorization': `Bearer ${token}` })
    };
  }

  async get<T>(endpoint: string): Promise<T> {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      headers: this.getHeaders()
    });
    
    if (!response.ok) {
      throw new Error(`API Error: ${response.statusText}`);
    }
    
    const data = await response.json();
    return data.data;
  }

  async post<T>(endpoint: string, body: any): Promise<T> {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(body)
    });
    
    let json: any = null;
    try { json = await response.json(); } catch (_) {}

    if (!response.ok) {
      const message = json?.message || json?.error || response.statusText;
      throw new Error(message);
    }

    return json?.data;
  }

  async put<T>(endpoint: string, body: any): Promise<T> {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(body)
    });
    
    if (!response.ok) {
      throw new Error(`API Error: ${response.statusText}`);
    }
    
    const data = await response.json();
    return data.data;
  }

  async delete(endpoint: string): Promise<void> {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      method: 'DELETE',
      headers: this.getHeaders()
    });
    
    if (!response.ok) {
      throw new Error(`API Error: ${response.statusText}`);
    }
  }

  // Course methods
  async getCourses(): Promise<Course[]> {
    return this.get<Course[]>('/courses');
  }

  async getEnrolledCourses(): Promise<Course[]> {
    return this.get<Course[]>('/courses/enrolled');
  }

  async createCourse(course: Partial<Course>): Promise<Course> {
    return this.post<Course>('/courses', course);
  }

  async enrollInCourse(courseId: string): Promise<any> {
    return this.post<any>(`/courses/${courseId}/enroll`, {});
  }

  // Assignment methods
  async getAssignments(courseId: string): Promise<Assignment[]> {
    return this.get<Assignment[]>(`/assignments/course/${courseId}`);
  }

  async createAssignment(assignment: Partial<Assignment>): Promise<Assignment> {
    return this.post<Assignment>('/assignments', assignment);
  }

  async submitAssignment(assignmentId: string, content: string): Promise<any> {
    return this.post<any>(`/assignments/${assignmentId}/submit`, { content });
  }

  // Discussion methods
  async getDiscussions(courseId: string): Promise<Discussion[]> {
    return this.get<Discussion[]>(`/discussions/course/${courseId}`);
  }

  async createDiscussion(discussion: Partial<Discussion>): Promise<Discussion> {
    return this.post<Discussion>('/discussions', discussion);
  }

  // Certificate methods
  async getCertificates(params?: { userId?: string; courseId?: string }): Promise<Certificate[]> {
    const query = new URLSearchParams();
    if (params?.userId) query.append('userId', params.userId);
    if (params?.courseId) query.append('courseId', params.courseId);
    const data = await this.get<any>(`/certificates${query.toString() ? `?${query.toString()}` : ''}`);
    return Array.isArray(data) ? data.map((item: any) => this.normalizeCertificate(item)) : [];
  }

  async issueCertificate(payload: { courseId: string; userId?: string; userEmail?: string }): Promise<Certificate> {
    const data = await this.post<any>('/certificates', payload);
    return this.normalizeCertificate(data);
  }

  async revokeCertificate(certificateId: string): Promise<void> {
    await this.delete(`/certificates/${certificateId}`);
  }

  // User methods
  async getUserProfile(): Promise<any> {
    return this.get<any>('/users/profile');
  }

  async updateUserProfile(payload: { firstName?: string; lastName?: string }): Promise<any> {
    return this.put<any>('/users/profile', payload);
  }

  async getDashboardStats(): Promise<any> {
    return this.get<any>('/users/dashboard');
  }
}

export const apiService = new ApiService();