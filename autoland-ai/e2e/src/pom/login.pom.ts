import { Page, Locator } from '@playwright/test';

export class LoginPage {
  readonly page: Page;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly loginButton: Locator;
  readonly registerLink: Locator;
  readonly registerEmailInput: Locator;
  readonly registerPasswordInput: Locator;
  readonly registerNameInput: Locator;
  readonly registerButton: Locator;
  readonly errorMessage: Locator;

  constructor(page: Page) {
    this.page = page;
    this.emailInput = page.locator('#email');
    this.passwordInput = page.locator('#password');
    this.loginButton = page.locator('#login-btn');
    this.registerLink = page.locator('#register-link');
    this.registerEmailInput = page.locator('#reg-email');
    this.registerPasswordInput = page.locator('#reg-password');
    this.registerNameInput = page.locator('#reg-name');
    this.registerButton = page.locator('#reg-btn');
    this.errorMessage = page.locator('#error-msg');
  }

  async navigate() {
    await this.page.goto('/login');
  }

  async login(email: string, pass: string) {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(pass);
    await this.loginButton.click();
  }

  async register(name: string, email: string, pass: string) {
    await this.registerLink.click();
    await this.registerNameInput.fill(name);
    await this.registerEmailInput.fill(email);
    await this.registerPasswordInput.fill(pass);
    await this.registerButton.click();
  }
}
