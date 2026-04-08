import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private baseUrl = 'http://localhost:8081/api';

  constructor(private http: HttpClient) { }

  private getHeaders(): HttpHeaders {
    return new HttpHeaders({
      'Content-Type': 'application/json'
    });
  }

  private getAuthHeaders(): HttpHeaders {
    const token = localStorage.getItem('token');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return new HttpHeaders(headers);
  }

  private getAuthHeadersNoContentType(): HttpHeaders {
    const token = localStorage.getItem('token');
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return new HttpHeaders(headers);
  }

  testConnection(): Observable<any> {
    return this.http.get(`${this.baseUrl}/test`, { headers: this.getHeaders() });
  }

  healthCheck(): Observable<any> {
    return this.http.get(`${this.baseUrl}/health`, { headers: this.getHeaders() });
  }

  echoMessage(data: any): Observable<any> {
    return this.http.post(`${this.baseUrl}/echo`, data, { headers: this.getHeaders() });
  }

  // Authentication Methods
  login(credentials: { email: string; password: string }): Observable<any> {
    return this.http.post(`${this.baseUrl}/auth/login`, credentials, { headers: this.getHeaders() });
  }

  register(userData: { name: string; email: string; password: string }): Observable<any> {
    return this.http.post(`${this.baseUrl}/auth/register`, userData, { headers: this.getHeaders() });
  }

  signupSendCode(payload: { name: string; email: string; password: string }): Observable<any> {
    return this.http.post(`${this.baseUrl}/auth/signup/send-code`, payload, { headers: this.getHeaders() });
  }

  signupVerifyCode(payload: { email: string; code: string }): Observable<any> {
    return this.http.post(`${this.baseUrl}/auth/signup/verify-code`, payload, { headers: this.getHeaders() });
  }

  verifyToken(token: string): Observable<any> {
    return this.http.get(`${this.baseUrl}/auth/verify?token=${token}`, { headers: this.getHeaders() });
  }

  forgotPassword(email: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/auth/forgot-password`, { email }, { headers: this.getHeaders() });
  }

  resetPassword(token: string, newPassword: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/auth/reset-password`, { token, newPassword }, { headers: this.getHeaders() });
  }

  updateProfilePhoto(photoUrl: string): Observable<any> {
    return this.http.put(`${this.baseUrl}/user/photo`, { photoUrl }, { headers: this.getAuthHeaders() });
  }

  changePassword(currentPassword: string, newPassword: string): Observable<any> {
    return this.http.put(`${this.baseUrl}/user/password`, { currentPassword, newPassword }, { headers: this.getAuthHeaders() });
  }

  createGeneration(prompt: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/generations`, { prompt }, { headers: this.getAuthHeaders() });
  }

  uploadDocument(file: File): Observable<any> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post(`${this.baseUrl}/documents/upload`, formData, { headers: this.getAuthHeadersNoContentType() });
  }

  getAdminUsers(): Observable<any> {
    return this.http.get(`${this.baseUrl}/admin/users`, { headers: this.getAuthHeaders() });
  }

  createAdminUser(userData: { name: string; email: string; password: string; role: string }): Observable<any> {
    return this.http.post(`${this.baseUrl}/admin/users`, userData, { headers: this.getAuthHeaders() });
  }

  updateAdminUser(userId: number, userData: { name?: string; email?: string; password?: string; role?: string }): Observable<any> {
    return this.http.put(`${this.baseUrl}/admin/users/${userId}`, userData, { headers: this.getAuthHeaders() });
  }

  deleteAdminUser(userId: number): Observable<any> {
    return this.http.delete(`${this.baseUrl}/admin/users/${userId}`, { headers: this.getAuthHeaders() });
  }

  getUserConversations(userId: number): Observable<any> {
    return this.http.get(`${this.baseUrl}/admin/conversations/user/${userId}`, { headers: this.getAuthHeaders() });
  }

  getConversationMessages(conversationId: number): Observable<any> {
    return this.http.get(`${this.baseUrl}/admin/conversations/${conversationId}/messages`, { headers: this.getAuthHeaders() });
  }
}
