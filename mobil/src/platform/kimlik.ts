/**
 * Oturum: gerçek modda Firebase Auth + Google ile giriş, sahte modda bellek içi kullanıcı.
 * Firebase modülleri yalnızca gerçek modda yüklenir; google-services.json olmayan derlemede
 * (sahte mod) native Firebase modülüne hiç dokunulmaz.
 */
export interface Kullanici {
  eposta: string | null;
  ad: string | null;
}

export interface Kimlik {
  /** Mevcut kullanıcıyı bildirir; aboneliği kaldıran fonksiyonu döndürür. */
  dinle(geriCagir: (k: Kullanici | null) => void): () => void;
  girisYap(): Promise<"basarili" | "vazgecildi">;
  cikisYap(): Promise<void>;
  tokenAl(zorla: boolean): Promise<string>;
}

export function sahteKimlik(): Kimlik {
  let kullanici: Kullanici | null = null;
  const dinleyiciler = new Set<(k: Kullanici | null) => void>();
  const yay = () => {
    for (const d of dinleyiciler) d(kullanici);
  };
  return {
    dinle(d) {
      dinleyiciler.add(d);
      d(kullanici);
      return () => dinleyiciler.delete(d);
    },
    async girisYap() {
      kullanici = { eposta: "deneme@ornek.com", ad: "Deneme kullanıcısı" };
      yay();
      return "basarili";
    },
    async cikisYap() {
      kullanici = null;
      yay();
    },
    async tokenAl() {
      return "sahte-token";
    },
  };
}

export async function firebaseKimlik(googleWebIstemciId: string): Promise<Kimlik> {
  const auth = await import("@react-native-firebase/auth");
  const { GoogleSignin, isSuccessResponse } = await import(
    "@react-native-google-signin/google-signin"
  );
  GoogleSignin.configure({ webClientId: googleWebIstemciId });
  const a = auth.getAuth();

  return {
    dinle(d) {
      return auth.onAuthStateChanged(a, (u) =>
        d(u ? { eposta: u.email ?? null, ad: u.displayName ?? null } : null),
      );
    },
    async girisYap() {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const yanit = await GoogleSignin.signIn();
      if (!isSuccessResponse(yanit)) return "vazgecildi";
      const idToken = yanit.data.idToken;
      if (!idToken) throw new Error("Google kimlik belirteci alınamadı.");
      await auth.signInWithCredential(a, auth.GoogleAuthProvider.credential(idToken));
      return "basarili";
    },
    async cikisYap() {
      await auth.signOut(a);
      await GoogleSignin.signOut().catch(() => {});
    },
    async tokenAl(zorla) {
      const u = a.currentUser;
      if (!u) throw new Error("Oturum yok.");
      return auth.getIdToken(u, zorla);
    },
  };
}
