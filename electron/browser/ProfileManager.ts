import fs from 'fs';
import path from 'path';
import { app } from 'electron';
import { BrowserProfile } from '../../shared/types';

interface ProfileRegistryData {
  activeProfileId: string;
  profiles: BrowserProfile[];
}

const DEFAULT_PROFILE: BrowserProfile = {
  id: 'default',
  name: 'Person 1',
  avatar: 'G',
  color: '#60a5fa',
  createdAt: Date.now(),
};

export const GUEST_PROFILE_ID = 'guest';

export class ProfileManager {
  private registryPath: string;
  private data: ProfileRegistryData;
  private isGuestActive = false;

  constructor() {
    this.registryPath = path.join(app.getPath('userData'), 'chrome-glass-profiles.json');
    this.data = this.load();
  }

  private load(): ProfileRegistryData {
    try {
      if (fs.existsSync(this.registryPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.registryPath, 'utf-8')) as Partial<ProfileRegistryData>;
        const profiles =
          Array.isArray(parsed.profiles) && parsed.profiles.length > 0
            ? parsed.profiles
            : [{ ...DEFAULT_PROFILE }];
        const activeProfileId =
          parsed.activeProfileId && profiles.some((p) => p.id === parsed.activeProfileId)
            ? parsed.activeProfileId
            : profiles[0].id;
        return { activeProfileId, profiles };
      }
    } catch (err) {
      console.error('[ProfileManager] Failed to load profile registry:', err);
    }
    return {
      activeProfileId: DEFAULT_PROFILE.id,
      profiles: [{ ...DEFAULT_PROFILE }],
    };
  }

  private save(): void {
    try {
      const dir = path.dirname(this.registryPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.registryPath, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('[ProfileManager] Failed to save profile registry:', err);
    }
  }

  public getState(): { profiles: BrowserProfile[]; activeProfileId: string } {
    const list = this.data.profiles.map((p) => ({ ...p }));
    if (this.isGuestActive) {
      list.push({
        id: GUEST_PROFILE_ID,
        name: 'Guest',
        avatar: '?',
        color: '#94a3b8',
        isGuest: true,
        createdAt: Date.now(),
      });
    }
    return {
      profiles: list,
      activeProfileId: this.isGuestActive ? GUEST_PROFILE_ID : this.data.activeProfileId,
    };
  }

  public getActiveProfileId(): string {
    return this.isGuestActive ? GUEST_PROFILE_ID : this.data.activeProfileId;
  }

  public isGuest(): boolean {
    return this.isGuestActive;
  }

  public getSessionPartition(): string {
    if (this.isGuestActive) {
      return `chrome-glass-guest-${Date.now()}`;
    }
    if (this.data.activeProfileId === 'default') {
      return 'persist:chrome-glass-web';
    }
    return `persist:chrome-glass-profile-${this.data.activeProfileId}`;
  }

  public createProfile(name: string, avatar: string, color: string): BrowserProfile {
    const cleanName = name.trim() || `Person ${this.data.profiles.length + 1}`;
    const profile: BrowserProfile = {
      id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      avatar: (avatar.trim() || cleanName.charAt(0)).slice(0, 2).toUpperCase(),
      color: color || '#60a5fa',
      createdAt: Date.now(),
    };
    this.data.profiles.push(profile);
    this.save();
    return { ...profile };
  }

  public switchProfile(profileId: string): boolean {
    if (profileId === GUEST_PROFILE_ID) {
      this.isGuestActive = true;
      return true;
    }
    if (!this.data.profiles.some((p) => p.id === profileId)) {
      return false;
    }
    this.isGuestActive = false;
    this.data.activeProfileId = profileId;
    this.save();
    return true;
  }

  public deleteProfile(profileId: string): boolean {
    if (profileId === 'default' || this.data.profiles.length <= 1) {
      return false;
    }
    this.data.profiles = this.data.profiles.filter((p) => p.id !== profileId);
    if (this.data.activeProfileId === profileId) {
      this.data.activeProfileId = this.data.profiles[0].id;
    }
    this.save();
    return true;
  }
}
