import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { getAuthErrorMessage, supabase } from "@/integrations/supabase/client";
import type { User, Session } from "@supabase/supabase-js";

export interface GuestProfile {
  id: string;
  username: string;
  createdAt: number;
}

const GUEST_STORAGE_KEY = "anivexa_guest_account";

const getOrCreateGuestProfile = (): GuestProfile => {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GuestProfile;
      if (parsed?.id && parsed?.username) return parsed;
    }
  } catch {
    // Ignore parse error
  }
  const suffix = Math.floor(1000 + Math.random() * 9000);
  const created: GuestProfile = {
    id: `guest-${Date.now().toString(36)}`,
    username: `Viewer #${suffix}`,
    createdAt: Date.now(),
  };
  try {
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(created));
  } catch {
    // Ignore storage error
  }
  return created;
};

interface AuthContextType {
  user: User | null;
  session: Session | null;
  guestProfile: GuestProfile;
  updateGuestProfile: (patch: Partial<GuestProfile>) => void;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  guestProfile: { id: "guest-local", username: "Viewer", createdAt: 0 },
  updateGuestProfile: () => {},
  loading: true,
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

// Keys that are safe to clear on logout (app preferences)
const APP_STORAGE_KEYS = [
  "default_avatar",
  "custom_home_bg",
  "custom_icon_pack",
  "custom_sidebar_bg",
  "custom_right_sidebar_bg",
  "uiPreferences",
];

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [guestProfile, setGuestProfile] = useState<GuestProfile>(getOrCreateGuestProfile);
  const [loading, setLoading] = useState(true);

  const updateGuestProfile = useCallback((patch: Partial<GuestProfile>) => {
    setGuestProfile((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  useEffect(() => {
    let mounted = true;

    const safetyTimeout = window.setTimeout(() => {
      if (mounted) setLoading(false);
    }, 10000);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!mounted) return;
      setSession(newSession);
      setUser(newSession?.user ?? null);
      setLoading(false);
    });

    const resolveSession = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!mounted) return;

        setSession(data.session);
        setUser(data.session?.user ?? null);
      } catch (error) {
        if (mounted) {
          console.error("Auth session initialization failed:", getAuthErrorMessage(error));
          setSession(null);
          setUser(null);
        }
      } finally {
        if (mounted) {
          clearTimeout(safetyTimeout);
          setLoading(false);
        }
      }
    };

    void resolveSession();

    return () => {
      mounted = false;
      clearTimeout(safetyTimeout);
      subscription.unsubscribe();
    };
  }, []);

  const signOut = useCallback(async () => {
    try {
      await supabase.auth.signOut({ scope: "global" });
    } catch (err) {
      console.error("AuthProvider: signOut error:", err);
    }

    APP_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
    sessionStorage.clear();

    window.location.href = "/auth";
  }, []);

  return (
    <AuthContext.Provider value={{ user, session, guestProfile, updateGuestProfile, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
