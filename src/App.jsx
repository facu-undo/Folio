import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
} from 'firebase/firestore';
import {
  Sparkles,
  Search,
  FolderPlus,
  Layers,
  Feather,
  LogOut,
  Mail,
  Lock,
  User as UserIcon,
  Loader2,
} from 'lucide-react';

// --- CONFIGURACIÓN DE FIREBASE ---
const firebaseConfig =
  typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : null;
const app = firebaseConfig ? initializeApp(firebaseConfig) : null;
const auth = app ? getAuth(app) : null;
const db = app ? getFirestore(app) : null;
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

// Mapa de íconos disponibles para carpetas
const ICON_MAP = {
  feather: Feather,
  layers: Layers,
  sparkles: Sparkles,
};

export default function App() {
  // --- AUTENTICACIÓN ---
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // --- ESTADO PRINCIPAL ---
  const [activeView, setActiveView] = useState('home'); // 'home' | folderId
  const [searchQuery, setSearchQuery] = useState('');
  const [folders, setFolders] = useState([]);
  const [notes, setNotes] = useState([]);
  const searchInputRef = useRef(null);

  // Inicialización única de Auth
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error('Error inicializando autenticación:', err);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Sincronización en tiempo real con Firestore
  useEffect(() => {
    if (!user || !db) return;

    const foldersRef = collection(db, 'artifacts', appId, 'users', user.uid, 'folders');
    const notesRef = collection(db, 'artifacts', appId, 'users', user.uid, 'notes');

    const unsubFolders = onSnapshot(
      foldersRef,
      (snapshot) => {
        const loadedFolders = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setFolders(loadedFolders);
      },
      (err) => console.error('Error escuchando carpetas:', err)
    );

    const unsubNotes = onSnapshot(
      notesRef,
      (snapshot) => {
        const loadedNotes = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        loadedNotes.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setNotes(loadedNotes);
      },
      (err) => console.error('Error escuchando notas:', err)
    );

    return () => {
      unsubFolders();
      unsubNotes();
    };
  }, [user]);

  // Handlers de Email/Password y cierre de sesión
  const handleEmailAuth = async (e) => {
    e.preventDefault();
    if (!auth) {
      setAuthError('Firebase no está configurado en este entorno.');
      return;
    }
    setAuthError('');
    setAuthLoading(true);
    try {
      if (authMode === 'register') {
        await createUserWithEmailAndPassword(auth, authEmail.trim(), authPassword);
      } else {
        await signInWithEmailAndPassword(auth, authEmail.trim(), authPassword);
      }
      setAuthEmail('');
      setAuthPassword('');
    } catch (err) {
      setAuthError(
        err.code === 'auth/email-already-in-use'
          ? 'Ese correo ya está registrado.'
          : err.code === 'auth/weak-password'
          ? 'La contraseña debe tener al menos 6 caracteres.'
          : 'No pudimos iniciar sesión. Revisá tu correo y contraseña.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      if (auth) await signOut(auth);
      setActiveView('home');
      setSearchQuery('');
    } catch (err) {
      console.error('Error cerrando sesión:', err);
    }
  };

  // Helpers para guardar/eliminar en Firestore
  const saveFolderToCloud = async (folder) => {
    if (!user || !db || !folder?.id) return;
    const ref = doc(db, 'artifacts', appId, 'users', user.uid, 'folders', folder.id);
    await setDoc(ref, folder, { merge: true });
  };

  const deleteFolderFromCloud = async (folderId) => {
    if (!user || !db || !folderId) return;
    const ref = doc(db, 'artifacts', appId, 'users', user.uid, 'folders', folderId);
    await deleteDoc(ref);
  };

  const saveNoteToCloud = async (note) => {
    if (!user || !db || !note?.id) return;
    const ref = doc(db, 'artifacts', appId, 'users', user.uid, 'notes', note.id);
    await setDoc(ref, note, { merge: true });
  };

  const deleteNoteFromCloud = async (noteId) => {
    if (!user || !db || !noteId) return;
    const ref = doc(db, 'artifacts', appId, 'users', user.uid, 'notes', noteId);
    await deleteDoc(ref);
  };

  const renderFolderIcon = (iconKey, className = 'w-4 h-4') => {
    const IconComp = ICON_MAP[iconKey] || Feather;
    return <IconComp className={className} />;
  };

  // Pantalla de carga inicial
  if (!authReady) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[#F9F9F7] text-[#1C1C1A]">
        <Loader2 className="w-6 h-6 animate-spin text-[#6E6E68]" />
      </div>
    );
  }

  // Pantalla de inicio de sesión / registro
  if (!user) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[#F9F9F7] text-[#1C1C1A] px-4">
        <div className="w-full max-w-sm bg-white border border-[#E5E5E0] rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-2.5 mb-2">
            <div className="w-8 h-8 rounded-lg bg-[#1C1C1A] text-[#F9F9F7] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">Folio</h1>
          </div>
          <p className="text-sm text-[#6E6E68] mb-6">
            {authMode === 'login'
              ? 'Iniciá sesión para acceder a tus reflexiones y carpetas.'
              : 'Creá tu cuenta para guardar y sincronizar tus datos.'}
          </p>

          <form onSubmit={handleEmailAuth} className="space-y-3">
            <div className="relative">
              <Mail className="w-4 h-4 text-[#8A8A82] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="tu@email.com"
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#F9F9F7] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-slate-400"
              />
            </div>

            <div className="relative">
              <Lock className="w-4 h-4 text-[#8A8A82] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={6}
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="Contraseña"
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#F9F9F7] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-slate-400"
              />
            </div>

            {authError && (
              <p className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 rounded-lg bg-[#1C1C1A] text-[#F9F9F7] text-sm font-medium hover:bg-[#2E2E2A] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
            >
              {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {authMode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setAuthMode(authMode === 'login' ? 'register' : 'login');
              setAuthError('');
            }}
            className="w-full mt-4 text-xs text-[#6E6E68] hover:text-[#1C1C1A] transition-colors"
          >
            {authMode === 'login'
              ? '¿No tenés cuenta? Registrate acá'
              : '¿Ya tenés cuenta? Iniciá sesión'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F9F9F7] text-[#1C1C1A] font-sans antialiased">
      {/* Barra superior */}
      <header className="w-full border-b border-[#E5E5E0] bg-white/80 backdrop-blur px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#1C1C1A] text-[#F9F9F7] flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="font-semibold tracking-tight">Folio</span>
        </div>

        {/* Buscador Global */}
        <div className="flex items-center gap-2 w-full max-w-md">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#8A8A82] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar ideas o etiquetas…"
              className="w-full pl-8 pr-8 py-1.5 text-sm bg-white border border-[#E5E5E0] rounded-lg placeholder:text-[#9A9A92] focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200/60 transition-all"
            />
          </div>
          <button
            onClick={handleSignOut}
            title={user?.email || 'Cerrar sesión'}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E5E5E0] bg-white text-xs text-[#6E6E68] hover:text-[#1C1C1A] hover:bg-[#F1F1EC] transition-colors shrink-0"
          >
            <UserIcon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline max-w-[120px] truncate">
              {user?.email || 'Cuenta'}
            </span>
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Contenido principal */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-medium">
            {activeView === 'home' ? 'Tus notas y carpetas' : 'Carpeta'}
          </h2>
          <span className="text-xs text-[#6E6E68]">
            {notes.length} notas · {folders.length} carpetas
          </span>
        </div>

        {notes.length === 0 ? (
          <div className="bg-white border border-[#E5E5E0] rounded-2xl p-8 text-center">
            <FolderPlus className="w-8 h-8 text-[#8A8A82] mx-auto mb-3" />
            <p className="text-sm text-[#6E6E68]">
              Tu espacio de Folio está listo. Cuando agregues carpetas o notas, aparecerán acá.
            </p>
          </div>
        ) : (
          <div className="grid gap-3">
            {notes.map((note) => (
              <div
                key={note.id}
                className="bg-white border border-[#E5E5E0] rounded-xl p-4"
              >
                <div className="flex items-center gap-2 mb-1">
                  {renderFolderIcon(note.icon, 'w-4 h-4 text-[#6E6E68]')}
                  <h3 className="font-medium text-sm">{note.title || 'Sin título'}</h3>
                </div>
                <p className="text-sm text-[#6E6E68]">{note.content}</p>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
