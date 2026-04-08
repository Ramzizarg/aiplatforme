import { Component, ViewEncapsulation } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { JsonPipe, CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from './services/api.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, JsonPipe, CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrl: './buildify-styles.css',
  encapsulation: ViewEncapsulation.None
})
export class App {
  title = 'AI Platform';
  promptText = '';
  isGenerating = false;

  // Auth modal state (plain properties for ngModel/*ngIf)
  showAuthModal = false;
  authStep: 'auth' | 'forgot' | 'reset' = 'auth';
  isLoginMode = true;
  authEmail = '';
  authPassword = '';
  authName = '';
  authError = '';
  authSuccess = '';
  isAuthLoading = false;

  forgotEmail = '';
  resetToken = '';
  resetNewPassword = '';

  // User state
  currentUser: any = null;
  isAuthenticated = false;

  showProfileMenu = false;
  showProfileSettings = false;
  profileSettingsTab: 'photo' | 'password' = 'photo';
  profilePhotoUrl = '';
  currentPassword = '';
  newPassword = '';
  profileError = '';
  profileSuccess = '';

  constructor(private apiService: ApiService) {
    this.consumeTokenFromUrl();
    this.consumeResetTokenFromUrl();
    // Check if user is already logged in
    this.checkAuthStatus();

    document.addEventListener('click', () => {
      this.showProfileMenu = false;
    });
  }

  private consumeTokenFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    if (token) {
      localStorage.setItem('token', token);
      // Clean URL
      params.delete('token');
      const newQuery = params.toString();
      const newUrl = window.location.pathname + (newQuery ? `?${newQuery}` : '');
      window.history.replaceState({}, document.title, newUrl);
    }
  }

  private consumeResetTokenFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const resetToken = params.get('resetToken');
    if (!resetToken) {
      return;
    }

    this.resetToken = resetToken;
    this.resetNewPassword = '';
    this.authError = '';
    this.authSuccess = '';
    this.authStep = 'reset';
    this.showAuthModal = true;

    params.delete('resetToken');
    const newQuery = params.toString();
    const newUrl = window.location.pathname + (newQuery ? `?${newQuery}` : '');
    window.history.replaceState({}, document.title, newUrl);
  }

  // Modal Methods
  openAuthModal() {
    if (this.isAuthenticated) {
      return;
    }
    this.showProfileMenu = false;
    this.showAuthModal = true;
    this.authStep = 'auth';
    this.authError = '';
    this.authSuccess = '';
    this.authEmail = '';
    this.authPassword = '';
    this.authName = '';
  }

  closeAuthModal() {
    this.showAuthModal = false;
    if (!this.resetToken) {
      this.authStep = 'auth';
    }
  }

  openForgotPassword() {
    this.authStep = 'forgot';
    this.authError = '';
    this.authSuccess = '';
    this.forgotEmail = this.authEmail || '';
  }

  backToLogin() {
    this.authStep = 'auth';
    this.authError = '';
    this.authSuccess = '';
  }

  sendForgotPassword() {
    this.authError = '';
    this.authSuccess = '';

    const email = (this.forgotEmail || '').trim();
    if (!email) {
      this.authError = 'Veuillez entrer votre email';
      return;
    }

    this.apiService.forgotPassword(email).subscribe({
      next: (res: any) => {
        this.authSuccess = res?.message || 'Email envoyé';
      },
      error: () => {
        this.authError = 'Erreur lors de l\'envoi de l\'email';
      }
    });
  }

  submitResetPassword() {
    this.authError = '';
    this.authSuccess = '';

    if (!this.resetToken) {
      this.authError = 'Token manquant';
      return;
    }
    if (!this.resetNewPassword || this.resetNewPassword.length < 6) {
      this.authError = 'Le mot de passe doit contenir au moins 6 caractères';
      return;
    }

    this.apiService.resetPassword(this.resetToken, this.resetNewPassword).subscribe({
      next: (res: any) => {
        this.authSuccess = res?.message || 'Mot de passe réinitialisé';
        this.resetToken = '';
        this.resetNewPassword = '';
        this.authStep = 'auth';
      },
      error: (err: any) => {
        this.authError = err?.error?.error || 'Erreur lors de la réinitialisation';
      }
    });
  }

  toggleProfileMenu(event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    this.showProfileMenu = !this.showProfileMenu;
  }

  openProfileSettings() {
    if (!this.isAuthenticated) {
      return;
    }
    this.showProfileMenu = false;
    this.profileError = '';
    this.profileSuccess = '';
    this.profilePhotoUrl = this.currentUser?.photoUrl || '';
    this.currentPassword = '';
    this.newPassword = '';
    this.showProfileSettings = true;
  }

  openProfilePhotoSettings() {
    this.profileSettingsTab = 'photo';
    this.openProfileSettings();
  }

  openPasswordSettings() {
    this.profileSettingsTab = 'password';
    this.openProfileSettings();
  }

  onProfilePhotoSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      this.profileError = 'Fichier non supporté (image uniquement)';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === 'string') {
        this.profilePhotoUrl = result; // base64 data URL
        this.profileError = '';
      }
    };
    reader.onerror = () => {
      this.profileError = 'Erreur lors de la lecture du fichier';
    };
    reader.readAsDataURL(file);
  }

  closeProfileSettings() {
    this.showProfileSettings = false;
  }

  saveProfilePhoto() {
    this.profileError = '';
    this.profileSuccess = '';

    if (!this.profilePhotoUrl.trim()) {
      this.profileError = 'Veuillez entrer une URL de photo';
      return;
    }

    this.apiService.updateProfilePhoto(this.profilePhotoUrl.trim()).subscribe({
      next: (res: any) => {
        this.currentUser = res.user;
        this.profileSuccess = 'Photo mise à jour';
      },
      error: (err: any) => {
        console.error('updateProfilePhoto error:', err);
        this.profileError = 'Erreur lors de la mise à jour de la photo';
      }
    });
  }

  changePassword() {
    this.profileError = '';
    this.profileSuccess = '';

    if (!this.currentPassword || !this.newPassword) {
      this.profileError = 'Veuillez remplir les deux mots de passe';
      return;
    }

    if (this.newPassword.length < 6) {
      this.profileError = 'Le mot de passe doit contenir au moins 6 caractères';
      return;
    }

    this.apiService.changePassword(this.currentPassword, this.newPassword).subscribe({
      next: () => {
        this.profileSuccess = 'Mot de passe mis à jour';
        this.currentPassword = '';
        this.newPassword = '';
      },
      error: (err: any) => {
        console.error('changePassword error:', err);
        this.profileError = err?.error?.error || 'Erreur lors du changement du mot de passe';
      }
    });
  }

  toggleAuthMode() {
    this.isLoginMode = !this.isLoginMode;
    this.authError = '';
    this.authSuccess = '';
  }

  // Social Login Methods
  loginWithGoogle() {
    window.location.href = 'http://localhost:8080/oauth2/authorization/google';
  }

  loginWithGitHub() {
    window.location.href = 'http://localhost:8080/oauth2/authorization/github';
  }

  // Email Auth Methods
  async handleEmailAuth(event: Event) {
    event.preventDefault();
    this.authError = '';
    this.authSuccess = '';

    const email = this.authEmail;
    const password = this.authPassword;
    const name = this.authName;
    
    if (!email || !password) {
      this.authError = 'Veuillez remplir tous les champs';
      return;
    }

    if (!this.isLoginMode && password.length < 6) {
      this.authError = 'Le mot de passe doit contenir au moins 6 caractères';
      return;
    }
    
    if (!this.isLoginMode && !name) {
      this.authError = 'Veuillez entrer votre nom';
      return;
    }
    
    this.isAuthLoading = true;
    
    try {
      if (this.isLoginMode) {
        // Login
        await this.loginWithEmail(email, password);
      } else {
        // Register
        await this.registerWithEmail(name, email, password);
      }
    } catch (error: any) {
      this.authError = error?.message || 'Une erreur est survenue';
    } finally {
      this.isAuthLoading = false;
    }
  }

  async loginWithEmail(email: string, password: string) {
    // Call backend API
    this.apiService.login({ email, password }).subscribe({
      next: (response: any) => {
        console.log('Login successful:', response);
        this.handleSuccessfulAuth(response.user);
        localStorage.setItem('token', response.token);
      },
      error: (error: any) => {
        console.error('Login error:', error);
        this.authError = 'Email ou mot de passe incorrect';
      }
    });
  }

  async registerWithEmail(name: string, email: string, password: string) {
    // Call backend API
    this.apiService.register({ name, email, password }).subscribe({
      next: (response: any) => {
        console.log('Registration successful:', response);
        this.authSuccess = 'Compte créé avec succès ! Connectez-vous maintenant.';
        this.isLoginMode = true;
        localStorage.setItem('token', response.token);
      },
      error: (error: any) => {
        console.error('Registration error:', error);
        this.authError = 'Erreur lors de la création du compte';
      }
    });
  }

  handleSuccessfulAuth(user: any) {
    this.currentUser = user;
    this.isAuthenticated = true;
    this.authSuccess = `Bienvenue, ${user.name} !`;

    if (user?.id != null) {
      document.title = `${this.title} - ID: ${user.id}`;
    }
    
    // Close modal after 1.5 seconds
    setTimeout(() => {
      this.closeAuthModal();
    }, 1500);
  }

  logout() {
    this.currentUser = null;
    this.isAuthenticated = false;
    this.showProfileMenu = false;
    this.showProfileSettings = false;
    localStorage.removeItem('token');
    document.title = this.title;
    console.log('Logged out');
  }

  checkAuthStatus() {
    const token = localStorage.getItem('token');
    if (token) {
      // Verify token with backend
      this.apiService.verifyToken(token).subscribe({
        next: (response: any) => {
          this.currentUser = response.user;
          this.isAuthenticated = true;
          this.authError = '';
          this.showAuthModal = false;

          if (response?.user?.id != null) {
            document.title = `${this.title} - ID: ${response.user.id}`;
          }
        },
        error: (err: any) => {
          localStorage.removeItem('token');
          this.isAuthenticated = false;
          this.currentUser = null;
          this.authError = 'Session expirée. Veuillez vous reconnecter.';
          this.showAuthModal = true;
          console.error('verifyToken error:', err);
        }
      });
    }
  }

  // App Methods
  startBuilding() {
    if (!this.isAuthenticated) {
      this.openAuthModal();
      return;
    }
    console.log('Starting to build...');
    // Future: Navigate to building interface
  }

  seeDemo() {
    console.log('Showing demo...');
    // Future: Show demo modal or navigate
  }

  generateApp() {
    if (!this.isAuthenticated) {
      this.openAuthModal();
      return;
    }

    if (!this.promptText.trim()) {
      console.log('Please enter a prompt');
      return;
    }

    this.isGenerating = true;
    console.log('Generating app with prompt:', this.promptText);

    this.apiService.createGeneration(this.promptText.trim()).subscribe({
      next: (res: any) => {
        console.log('Generation saved:', res);
      },
      error: (err: any) => {
        console.error('createGeneration error:', err);
      }
    });

    // Simulate API call to backend
    setTimeout(() => {
      this.isGenerating = false;
      console.log('App generation complete!');
    }, 2000);
  }
}
