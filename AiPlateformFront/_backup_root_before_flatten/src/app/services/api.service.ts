import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private baseUrl = 'http://localhost:8080/api';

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
}
