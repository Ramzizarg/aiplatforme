import { Component, NgZone, OnDestroy, ViewEncapsulation } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from './services/api.service';
import { SpeechRecognitionService } from './services/speech-recognition.service';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-root',
  imports: [CommonModule, FormsModule, TranslateModule],
  templateUrl: './app.component.html',
  styleUrl: './buildify-styles.css',
  encapsulation: ViewEncapsulation.None
})
export class App implements OnDestroy {
  title = 'AiPlateforme';
  currentLang: 'fr' | 'en' = 'fr';
  promptText = '';
  isGenerating = false;

  isListening = false;
  voiceError = '';
  voiceSupported = false;
  private voiceSessionId = 0;

  activePage: 'home' | 'admin' = 'home';

  // Admin state
  adminTab: 'dashboard' | 'users' | 'discussions' = 'dashboard';
  adminUsers: any[] = [];
  showUserModal = false;
  userModalMode: 'create' | 'edit' = 'create';
  selectedUser: any = null;
  userForm = { name: '', email: '', password: '', role: 'USER' };
  adminLoading = false;
  adminError = '';

  // Admin discussions state
  adminDiscussionsLoading = false;
  adminDiscussionsError = '';
  adminSelectedUser: any = null;
  adminUserConversations: any[] = [];
  adminSelectedConversation: any = null;
  adminConversationMessages: any[] = [];

  uploadError = '';
  uploadSuccess = '';
  isUploading = false;

  /** Local preview + file for composer (+) — upload runs when logged in */
  composerAttachment: { file: File; previewUrl: string; name: string } | null = null;
  pendingAuthUpload = false;

  // Auth modal state (plain properties for ngModel/*ngIf)
  showAuthModal = false;
  authStep: 'auth' | 'forgot' | 'reset' | 'verify' = 'auth';
  isLoginMode = true;
  authEmail = '';
  authPassword = '';
  authName = '';
  signupCode = '';
  signupPendingEmail = '';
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
  showAdminUserMenu = false;
  showProfileSettings = false;
  profileSettingsTab: 'photo' | 'password' = 'photo';
  profilePhotoUrl = '';
  currentPassword = '';
  newPassword = '';
  profileError = '';
  profileSuccess = '';

  /** Rotating typewriter hint in the composer (empty field only) */
  demoGhostText = '';
  private readonly demoLineKeys = [
    'HERO.DEMO_LINE_1',
    'HERO.DEMO_LINE_2',
    'HERO.DEMO_LINE_3',
    'HERO.DEMO_LINE_4',
    'HERO.DEMO_LINE_5'
  ];
  private demoLines: string[] = [];
  private demoLineIndex = 0;
  private demoCharIndex = 0;
  private demoPhase: 'typing' | 'holding' = 'typing';
  private demoLineStartedAt = 0;
  private demoHoldUntil = 0;
  /** Target seconds per line (typing + pause ≈ this) */
  private readonly demoLinePeriodMs = 3000;
  private readonly demoMinHoldMs = 900;
  private readonly demoTickMs = 45;
  private promptDemoInterval: ReturnType<typeof setInterval> | null = null;
  private langChangeSub: Subscription | null = null;

  constructor(
    private apiService: ApiService,
    private translate: TranslateService,
    private speech: SpeechRecognitionService,
    private ngZone: NgZone
  ) {
    this.voiceSupported = this.speech.isSupported();
    this.initLanguage();
    this.consumeTokenFromUrl();
    this.consumeResetTokenFromUrl();
    this.syncPageFromUrl();
    // Check if user is already logged in
    this.checkAuthStatus();

    document.addEventListener('click', () => {
      this.showProfileMenu = false;
      this.showAdminUserMenu = false;
    });

    window.addEventListener('popstate', () => {
      this.syncPageFromUrl();
    });

    this.langChangeSub = this.translate.onLangChange.subscribe(() => this.refreshDemoLines());
    this.refreshDemoLines();
    this.demoLineStartedAt = Date.now();
    this.startPromptDemo();
    setTimeout(() => this.refreshDemoLines(), 0);
  }

  private syncPageFromUrl() {
    const path = (window.location.pathname || '').toLowerCase();
    if (path === '/admin') {
      // Avoid blank screen if not authenticated/admin
      if (this.currentUser?.role === 'ADMIN') {
        this.activePage = 'admin';
      } else {
        this.activePage = 'home';
        window.history.replaceState({}, document.title, '/');
      }
      return;
    }
    this.activePage = 'home';
  }

  goHome(event?: Event) {
    if (event) {
      event.preventDefault();
    }
    // Admin users stay on admin dashboard
    if (this.currentUser?.role === 'ADMIN') {
      this.activePage = 'admin';
      return;
    }
    this.activePage = 'home';
    window.history.pushState({}, document.title, '/');
  }

  triggerUploadFileInput(fileInput: HTMLInputElement, event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    this.uploadError = '';
    this.uploadSuccess = '';
    fileInput.click();
  }

  onComposerAddClick(fileInput: HTMLInputElement, event?: Event) {
    this.triggerUploadFileInput(fileInput, event);
  }

  isImageAttachment(): boolean {
    const t = (this.composerAttachment?.file.type || '').toLowerCase();
    return t.startsWith('image/');
  }

  removeComposerAttachment() {
    if (this.composerAttachment?.previewUrl) {
      URL.revokeObjectURL(this.composerAttachment.previewUrl);
    }
    this.composerAttachment = null;
    this.pendingAuthUpload = false;
    this.uploadError = '';
  }

  private setComposerAttachmentFromFile(file: File) {
    if (this.composerAttachment?.previewUrl) {
      URL.revokeObjectURL(this.composerAttachment.previewUrl);
    }
    const previewUrl = URL.createObjectURL(file);
    this.composerAttachment = { file, previewUrl, name: file.name };
  }

  onUploadFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    this.applyComposerFile(file);
  }

  onComposerDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.applyComposerFile(file);
    }
  }

  onComposerDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
  }

  private applyComposerFile(file: File) {
    const type = (file.type || '').toLowerCase();
    const isPdf = type === 'application/pdf';
    const isImage = type.startsWith('image/');
    if (!isPdf && !isImage) {
      this.uploadError = this.translate.instant('HERO.ATTACH_ERR_TYPE');
      return;
    }
    if (file.size > 18 * 1024 * 1024) {
      this.uploadError = this.translate.instant('HERO.ATTACH_ERR_SIZE');
      return;
    }

    this.uploadError = '';
    this.uploadSuccess = '';
    this.setComposerAttachmentFromFile(file);

    if (!this.isAuthenticated) {
      this.pendingAuthUpload = true;
      this.openAuthModal();
      this.authError = '';
      // set after openAuthModal (it clears authSuccess)
      this.authSuccess = this.translate.instant('HERO.ATTACH_LOGIN_HINT');
      return;
    }

    this.uploadComposerAttachment();
  }

  private uploadComposerAttachment() {
    if (!this.composerAttachment) {
      return;
    }
    const file = this.composerAttachment.file;
    this.isUploading = true;
    this.uploadError = '';
    this.uploadSuccess = '';

    this.apiService.uploadDocument(file).subscribe({
      next: () => {
        this.uploadSuccess = this.translate.instant('HERO.ATTACH_UPLOAD_OK');
        this.isUploading = false;
        this.pendingAuthUpload = false;
      },
      error: (err: any) => {
        console.error('uploadDocument error:', err);
        this.uploadError = err?.error?.error || this.translate.instant('HERO.ATTACH_UPLOAD_ERR');
        this.isUploading = false;
      }
    });
  }

  private initLanguage() {
    const saved = (localStorage.getItem('lang') || '').toLowerCase();
    const lang = (saved === 'en' || saved === 'fr') ? (saved as 'en' | 'fr') : 'fr';
    this.currentLang = lang;
    this.translate.setDefaultLang('fr');
    this.translate.use(lang);
  }

  private refreshDemoLines() {
    this.demoLines = this.demoLineKeys.map((k) => this.translate.instant(k));
  }

  private startPromptDemo() {
    if (this.promptDemoInterval) {
      return;
    }
    this.promptDemoInterval = setInterval(() => this.tickPromptDemo(), this.demoTickMs);
  }

  private stopPromptDemo() {
    if (this.promptDemoInterval) {
      clearInterval(this.promptDemoInterval);
      this.promptDemoInterval = null;
    }
  }

  private tickPromptDemo() {
    this.ngZone.run(() => {
      if (this.activePage !== 'home' || this.promptText.trim()) {
        this.demoGhostText = '';
        return;
      }
      if (this.demoLines.length === 0) {
        this.refreshDemoLines();
      }
      const lines = this.demoLines;
      if (lines.length === 0) {
        return;
      }
      const full = lines[this.demoLineIndex % lines.length];
      const now = Date.now();
      if (this.demoPhase === 'typing') {
        if (this.demoCharIndex < full.length) {
          this.demoCharIndex++;
          this.demoGhostText = full.slice(0, this.demoCharIndex);
        } else {
          this.demoPhase = 'holding';
          const elapsed = now - this.demoLineStartedAt;
          const holdMs = Math.max(this.demoMinHoldMs, this.demoLinePeriodMs - elapsed);
          this.demoHoldUntil = now + holdMs;
        }
      } else if (now >= this.demoHoldUntil) {
        this.demoLineIndex++;
        this.demoCharIndex = 0;
        this.demoGhostText = '';
        this.demoPhase = 'typing';
        this.demoLineStartedAt = Date.now();
      }
    });
  }

  setLanguage(lang: 'fr' | 'en') {
    if (this.isListening) {
      this.voiceSessionId++;
      this.speech.abort();
      this.isListening = false;
    }
    this.currentLang = lang;
    localStorage.setItem('lang', lang);
    this.translate.use(lang);
    this.refreshDemoLines();
    this.demoLineIndex = 0;
    this.demoCharIndex = 0;
    this.demoPhase = 'typing';
    this.demoGhostText = '';
    this.demoLineStartedAt = Date.now();
  }

  toggleLanguage() {
    this.setLanguage(this.currentLang === 'fr' ? 'en' : 'fr');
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
    this.signupCode = '';
    this.signupPendingEmail = '';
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

  backToSignup() {
    this.authStep = 'auth';
    this.authError = '';
    this.authSuccess = '';
    this.signupCode = '';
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
    this.showAdminUserMenu = false;
    this.profileError = '';
    this.profileSuccess = '';
    this.profilePhotoUrl = this.currentUser?.photoUrl || '';
    this.currentPassword = '';
    this.newPassword = '';
    this.showProfileSettings = true;
  }

  toggleAdminUserMenu(event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    this.showAdminUserMenu = !this.showAdminUserMenu;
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
    this.authStep = 'auth';
    this.signupCode = '';
    this.signupPendingEmail = '';
  }

  // Social Login Methods
  loginWithGoogle() {
    window.location.href = 'http://localhost:8081/oauth2/authorization/google';
  }

  loginWithGitHub() {
    window.location.href = 'http://localhost:8081/oauth2/authorization/github';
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
    this.apiService.signupSendCode({ name, email, password }).subscribe({
      next: (res: any) => {
        this.signupPendingEmail = (email || '').trim();
        this.signupCode = '';
        this.authStep = 'verify';
        this.authSuccess = res?.message || 'Code envoyé. Vérifiez votre email.';
      },
      error: (error: any) => {
        console.error('Registration error:', error);
        this.authError = error?.error?.error || 'Erreur lors de l\'envoi du code';
      }
    });
  }

  submitSignupVerification() {
    this.authError = '';
    this.authSuccess = '';

    const email = (this.signupPendingEmail || this.authEmail || '').trim();
    const code = (this.signupCode || '').trim();
    if (!email || !code) {
      this.authError = 'Email et code requis';
      return;
    }

    this.isAuthLoading = true;
    this.apiService.signupVerifyCode({ email, code }).subscribe({
      next: () => {
        this.isAuthLoading = false;
        this.isLoginMode = true;
        this.authStep = 'auth';
        this.authPassword = '';
        this.signupCode = '';
        this.signupPendingEmail = '';
        this.authSuccess = 'Compte vérifié. Connectez-vous maintenant.';
      },
      error: (error: any) => {
        console.error('verifySignupCode error:', error);
        this.isAuthLoading = false;
        this.authError = error?.error?.error || 'Code invalide';
      }
    });
  }

  handleSuccessfulAuth(user: any) {
    this.currentUser = user;
    this.isAuthenticated = true;
    this.authSuccess = `Bienvenue, ${user.name} !`;

    if (this.pendingAuthUpload && this.composerAttachment) {
      this.pendingAuthUpload = false;
      this.uploadComposerAttachment();
    }
    
    // Redirect ADMIN users to admin dashboard
    if (user?.role === 'ADMIN') {
      setTimeout(() => {
        this.closeAuthModal();
        this.goToAdmin();
      }, 800);
      return;
    }
    
    // Close modal after 1.5 seconds for regular users
    setTimeout(() => {
      this.closeAuthModal();
    }, 1500);
  }

  logout() {
    this.removeComposerAttachment();
    this.currentUser = null;
    this.isAuthenticated = false;
    this.showProfileMenu = false;
    this.showAdminUserMenu = false;
    this.showProfileSettings = false;
    localStorage.removeItem('token');
    document.title = this.title;
    console.log('Logged out');

    // Ensure we don't stay on /admin (blank screen)
    this.activePage = 'home';
    this.adminTab = 'dashboard';
    window.history.pushState({}, document.title, '/');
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
          // If user is admin, redirect to admin dashboard
          if (response.user?.role === 'ADMIN') {
            this.activePage = 'admin';
            this.adminTab = 'dashboard';
            this.loadAdminData();
            window.history.pushState({}, document.title, '/admin');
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

  ngOnDestroy(): void {
    this.langChangeSub?.unsubscribe();
    this.langChangeSub = null;
    this.stopPromptDemo();
    this.voiceSessionId++;
    this.speech.abort();
    this.removeComposerAttachment();
  }

  toggleVoiceInput(event?: Event) {
    event?.preventDefault();
    event?.stopPropagation();
    if (!this.speech.isSupported()) {
      this.voiceError = this.translate.instant('HERO.VOICE_ERR_UNSUPPORTED');
      return;
    }
    if (this.isListening) {
      this.voiceSessionId++;
      this.speech.abort();
      this.isListening = false;
      return;
    }
    this.voiceError = '';
    this.voiceSessionId++;
    const sid = this.voiceSessionId;
    this.speech.abort();
    this.isListening = true;
    const lang = this.currentLang === 'fr' ? 'fr-FR' : 'en-US';
    const base = this.promptText;
    this.speech.start({
      lang,
      baseText: base,
      onUpdate: (text) => {
        if (sid !== this.voiceSessionId) {
          return;
        }
        this.promptText = text;
      },
      onEnd: () => {
        if (sid !== this.voiceSessionId) {
          return;
        }
        this.isListening = false;
      },
      onError: (code) => {
        if (sid !== this.voiceSessionId) {
          return;
        }
        this.isListening = false;
        this.voiceError = this.voiceErrorMessage(code);
      }
    });
  }

  private voiceErrorMessage(code: string): string {
    const keys: Record<string, string> = {
      'not-allowed': 'HERO.VOICE_ERR_NOT_ALLOWED',
      'audio-capture': 'HERO.VOICE_ERR_AUDIO_CAPTURE',
      network: 'HERO.VOICE_ERR_NETWORK',
      'service-not-allowed': 'HERO.VOICE_ERR_SERVICE',
      unsupported: 'HERO.VOICE_ERR_UNSUPPORTED',
      'start-failed': 'HERO.VOICE_ERR_START',
      unknown: 'HERO.VOICE_ERR_GENERIC'
    };
    const key = keys[code] ?? 'HERO.VOICE_ERR_GENERIC';
    return this.translate.instant(key);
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

  // Admin Methods
  goToAdmin() {
    if (!this.isAuthenticated || this.currentUser?.role !== 'ADMIN') {
      // Silently redirect non-admin users to home
      this.goHome();
      return;
    }
    this.activePage = 'admin';
    this.adminTab = 'dashboard';
    this.loadAdminData();
    window.history.pushState({}, document.title, '/admin');
  }

  setAdminTab(tab: 'dashboard' | 'users' | 'discussions') {
    this.adminTab = tab;
  }

  goToDiscussions() {
    if (!this.isAuthenticated || this.currentUser?.role !== 'ADMIN') {
      this.goHome();
      return;
    }

    this.adminTab = 'discussions';
    this.adminDiscussionsError = '';

    const afterUsersLoaded = () => {
      if (!this.adminSelectedUser && this.adminUsers?.[0]) {
        this.selectDiscussionUser(this.adminUsers[0]);
      }
    };

    if (!this.adminUsers || this.adminUsers.length === 0) {
      this.loadAdminUsers(afterUsersLoaded);
    } else {
      afterUsersLoaded();
    }
  }

  loadAdminData() {
    this.loadAdminUsers();
  }

  loadAdminUsers(onDone?: () => void) {
    this.adminLoading = true;
    this.apiService.getAdminUsers().subscribe({
      next: (res: any) => {
        this.adminUsers = res.users || [];
        this.adminLoading = false;
        if (onDone) {
          onDone();
        }
      },
      error: (err: any) => {
        console.error('getAdminUsers error:', err);
        this.adminError = err?.error?.error || 'Erreur lors du chargement des utilisateurs';
        this.adminLoading = false;
      }
    });
  }

  selectDiscussionUser(user: any) {
    if (!user?.id) {
      return;
    }

    this.adminSelectedUser = user;
    this.adminSelectedConversation = null;
    this.adminConversationMessages = [];
    this.adminUserConversations = [];
    this.adminDiscussionsError = '';
    this.adminDiscussionsLoading = true;

    this.apiService.getUserConversations(user.id).subscribe({
      next: (res: any) => {
        this.adminUserConversations = res?.conversations || [];
        this.adminDiscussionsLoading = false;
      },
      error: (err: any) => {
        console.error('getUserConversations error:', err);
        this.adminDiscussionsError = err?.error?.error || 'Erreur lors du chargement des conversations';
        this.adminDiscussionsLoading = false;
      }
    });
  }

  selectDiscussionConversation(conversation: any) {
    const id = conversation?.id;
    if (!id) {
      return;
    }

    this.adminSelectedConversation = conversation;
    this.adminConversationMessages = [];
    this.adminDiscussionsError = '';
    this.adminDiscussionsLoading = true;

    this.apiService.getConversationMessages(id).subscribe({
      next: (res: any) => {
        this.adminConversationMessages = res?.messages || [];
        this.adminDiscussionsLoading = false;
      },
      error: (err: any) => {
        console.error('getConversationMessages error:', err);
        this.adminDiscussionsError = err?.error?.error || 'Erreur lors du chargement des messages';
        this.adminDiscussionsLoading = false;
      }
    });
  }

  openUserModal(mode: 'create' | 'edit', user?: any) {
    this.userModalMode = mode;
    this.selectedUser = user || null;
    this.userForm = mode === 'edit' && user ? { 
      name: user.name || '', 
      email: user.email || '', 
      password: '', 
      role: user.role || 'USER' 
    } : { name: '', email: '', password: '', role: 'USER' };
    this.showUserModal = true;
  }

  closeUserModal() {
    this.showUserModal = false;
    this.selectedUser = null;
    this.userForm = { name: '', email: '', password: '', role: 'USER' };
  }

  saveUser() {
    if (this.userModalMode === 'create') {
      this.apiService.createAdminUser(this.userForm).subscribe({
        next: () => {
          this.loadAdminUsers();
          this.closeUserModal();
        },
        error: (err: any) => {
          this.adminError = err?.error?.error || 'Erreur lors de la création';
        }
      });
    } else if (this.selectedUser?.id) {
      this.apiService.updateAdminUser(this.selectedUser.id, this.userForm).subscribe({
        next: () => {
          this.loadAdminUsers();
          this.closeUserModal();
        },
        error: (err: any) => {
          this.adminError = err?.error?.error || 'Erreur lors de la mise à jour';
        }
      });
    }
  }

  deleteUser(userId: number) {
    if (confirm('Êtes-vous sûr de vouloir supprimer cet utilisateur ?')) {
      this.apiService.deleteAdminUser(userId).subscribe({
        next: () => {
          this.loadAdminUsers();
        },
        error: (err: any) => {
          this.adminError = err?.error?.error || 'Erreur lors de la suppression';
        }
      });
    }
  }
}
