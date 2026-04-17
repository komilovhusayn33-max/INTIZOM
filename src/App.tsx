import { useState, useEffect, useMemo, ReactNode, FormEvent, useRef, ChangeEvent } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Plus, 
  Trash2, 
  CheckCircle2, 
  XCircle,
  Circle, 
  Calendar, 
  LayoutDashboard, 
  Settings, 
  TrendingUp,
  Clock,
  ChevronRight,
  AlertCircle,
  User as UserIcon,
  Phone,
  Mail,
  ArrowRight,
  LogOut,
  RotateCcw,
  RefreshCw,
  Check,
  Users,
  Camera,
  Award,
  Search,
  Trophy,
  Moon,
  TrendingDown
} from "lucide-react";
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from "recharts";
import { 
  auth, 
  db, 
  storage, 
  googleProvider, 
  signInWithPopup, 
  signInAnonymously,
  onAuthStateChanged, 
  signOut, 
  doc, 
  setDoc, 
  getDoc, 
  onSnapshot, 
  collection, 
  query, 
  orderBy, 
  limit, 
  ref, 
  uploadString, 
  getDownloadURL 
} from "./firebase";

interface UserData {
  name: string;
  phone: string;
  email: string;
  photoURL?: string;
  notifications?: {
    enabled: boolean;
    sound: boolean;
  };
  stats?: {
    total: number;
    completed: number;
    failed: number;
    percentage: number;
  };
  lastDayStats?: {
    total: number;
    completed: number;
    failed: number;
    percentage: number;
    date: number;
  };
  lifetimeStats?: {
    totalTasks: number;
    completedTasks: number;
    failedTasks: number;
    daysCount: number;
  };
  history?: {
    date: number;
    completed: number;
    total: number;
    percentage: number;
  }[];
}

type TaskStatus = "pending" | "completed" | "failed";

interface Task {
  id: string;
  text: string;
  status: TaskStatus;
  createdAt: number;
}

const DEFAULT_DAILY_TASKS = [
  "Tahajjud",
  "Qur'on 1 bet+",
  "Tongi zikr",
  "Zuho",
  "1 km yugurish/yurish",
  "10 daqiqa jismoniy mashq",
  "G'iybat, so'kinish, yolg'on (tark qilish)",
  "Qo'shiq, kino ko'rmaslik",
  "Namozdan oldin misvoq",
  "Nomahramga qaramaslik",
  "Kimgadir yaxshilik qilish",
  "Namozlarni qoldirmaslik",
  "Ertaroq uxlash",
  "Tungi zikrlar"
];

const formatDateUz = (date: Date | number) => {
  const d = new Date(date);
  const months = ['YANVAR', 'FEVRAL', 'MART', 'APREL', 'MAY', 'IYUN', 'IYUL', 'AVGUST', 'SENTYABR', 'OKTYABR', 'NOYABR', 'DEKABR'];
  const days = ['YAKSHANBA', 'DUSHANBA', 'SESHANBA', 'CHORSHANBA', 'PAYSHANBA', 'JUMA', 'SHANBA'];
  return `${d.getDate()}-${months[d.getMonth()]} ${days[d.getDay()]}`;
};

const MosqueIcon = ({ size = 24, color = "currentColor" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 22h20" />
    <path d="M12 2v4" />
    <path d="M12 6c-3.3 0-6 2.7-6 6v10h12V12c0-3.3-2.7-6-6-6z" />
    <path d="M6 18h12" />
    <path d="M9 22v-4a3 3 0 0 1 6 0v4" />
    <path d="M4 22v-7c0-1.1.9-2 2-2s2 .9 2 2v7" />
    <path d="M16 22v-7c0-1.1.9-2 2-2s2 .9 2 2v7" />
  </svg>
);

export default function App() {
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [userProfile, setUserProfile] = useState<UserData | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [communityUsers, setCommunityUsers] = useState<(UserData & { id: string })[]>([]);
  const [prayerTimes] = useState({
    Bomdod: "04:45",
    Peshin: "12:30",
    Asr: "17:15",
    Shom: "19:05",
    Xufton: "20:30"
  });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"tasks" | "community" | "stats" | "settings">("tasks");
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [showNotificationSettings, setShowNotificationSettings] = useState(false);
  const [editForm, setEditForm] = useState({ name: "", phone: "" });
  const [inputValue, setInputValue] = useState("");
  const [regForm, setRegForm] = useState<UserData>({ name: "", phone: "", email: "" });
  const [regError, setRegError] = useState("");
  const [confirmModal, setConfirmModal] = useState<{
    show: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({ show: false, title: "", message: "", onConfirm: () => {} });
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
        const userDoc = await getDoc(doc(db, "users", user.uid));
        if (userDoc.exists()) {
          const data = userDoc.data();
          setUserProfile(data as UserData);
          setTasks(data.tasks || []);
        } else {
          setRegForm({
            name: user.displayName || "",
            email: user.email || "",
            phone: ""
          });
        }
      } else {
        setCurrentUser(null);
        setUserProfile(null);
        setTasks([]);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Community Listener
  useEffect(() => {
    // We still want community data for ranking, but it's not a main tab anymore
    const q = query(collection(db, "users"), orderBy("lifetimeStats.completedTasks", "desc"), limit(50));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const users = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as UserData & { id: string }));
      setCommunityUsers(users);
    });
    return () => unsubscribe();
  }, []);

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter(t => t.status === "completed").length;
    const failed = tasks.filter(t => t.status === "failed").length;
    const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);
    return { total, completed, failed, percentage };
  }, [tasks]);

  const weeklyChartData = useMemo(() => {
    const history = userProfile?.history || [];
    const days = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];
    
    // Get last 7 days of history or fill with placeholders
    const chartData = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dayName = days[d.getDay()];
      
      // Find matching history item
      const historyItem = history.find(h => {
        const hDate = new Date(h.date);
        return hDate.getDate() === d.getDate() && hDate.getMonth() === d.getMonth();
      });
      
      chartData.push({
        day: dayName,
        value: i === 0 ? stats.percentage : (historyItem?.percentage || 0)
      });
    }
    return chartData;
  }, [userProfile?.history, stats.percentage]);

  // Sync with Firestore
  useEffect(() => {
    if (currentUser && userProfile) {
      const updateData = async () => {
        try {
          await setDoc(doc(db, "users", currentUser.uid), {
            ...userProfile,
            tasks,
            stats,
            lastUpdated: Date.now()
          }, { merge: true });
        } catch (error) {
          console.error("Error updating Firestore:", error);
        }
      };
      updateData();
    }
  }, [tasks, stats, currentUser, userProfile]);

  // Notification Scheduler
  useEffect(() => {
    if (!userProfile?.notifications?.enabled) return;

    const checkTime = () => {
      const now = new Date();
      const currentHours = now.getHours().toString().padStart(2, '0');
      const currentMinutes = now.getMinutes().toString().padStart(2, '0');
      const currentTime = `${currentHours}:${currentMinutes}`;
      
      const lastNotifiedDate = localStorage.getItem('lastBomdodNotification');
      const todayDate = now.toDateString();

      if (currentTime === prayerTimes.Bomdod && lastNotifiedDate !== todayDate) {
        if ('Notification' in window && Notification.permission === "granted") {
          new Notification("Bomdod vaqti kirdi!", {
            body: "Tahajjud va Bomdod namozini o'qish vaqti bo'ldi. Kuningizni barakali boshlang!",
            icon: "https://cdn-icons-png.flaticon.com/512/3063/3063161.png",
            silent: !userProfile.notifications.sound
          });
          
          if (userProfile.notifications.sound) {
            try {
              const audio = new Audio("https://actions.google.com/sounds/v1/alarms/beep_short.ogg");
              audio.play().catch(e => console.log("Audio play blocked:", e));
            } catch (e) {}
          }
          
          localStorage.setItem('lastBomdodNotification', todayDate);
        }
      }
    };

    const interval = setInterval(checkTime, 60000);
    checkTime();

    return () => clearInterval(interval);
  }, [userProfile?.notifications, prayerTimes.Bomdod]);

  const handleContinue = async () => {
    try {
      setLoading(true);
      await signInAnonymously(auth);
    } catch (error: any) {
      console.error("Anonymous login error:", error);
      if (error.code === 'auth/operation-not-allowed') {
        alert("Xatolik! Firebase konsolida 'Anonymous' (Anonim) kirish usuli yoqilmagan. Iltimos, Firebase > Authentication > Sign-in method bo'limidan uni yoqing.");
      } else {
        alert("Kirishda xatolik yuz berdi: " + error.message);
      }
      setLoading(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    if (!regForm.name || !regForm.phone || !regForm.email) {
      setRegError("Iltimos, barcha maydonlarni to'ldiring");
      return;
    }
    if (currentUser) {
      const initialTasks = DEFAULT_DAILY_TASKS.map(text => ({
        id: crypto.randomUUID(),
        text,
        status: "pending" as TaskStatus,
        createdAt: Date.now()
      }));
      const profile = { ...regForm, stats: { total: 14, completed: 0, failed: 0, percentage: 0 } };
      await setDoc(doc(db, "users", currentUser.uid), {
        ...profile,
        tasks: initialTasks,
        lastUpdated: Date.now()
      });
      setUserProfile(profile);
      setTasks(initialTasks);
    }
  };

  const handleLogout = async () => {
    setConfirmModal({
      show: true,
      title: "Chiqish",
      message: "Haqiqatan ham chiqmoqchimisiz?",
      onConfirm: async () => {
        await signOut(auth);
        setCurrentUser(null);
        setConfirmModal(prev => ({ ...prev, show: false }));
      }
    });
  };

  const addTask = () => {
    if (inputValue.trim()) {
      const newTask: Task = {
        id: crypto.randomUUID(),
        text: inputValue.trim(),
        status: "pending",
        createdAt: Date.now(),
      };
      setTasks([newTask, ...tasks]);
      setInputValue("");
    }
  };

  const setTaskStatus = (id: string, status: TaskStatus) => {
    setTasks(tasks.map(task => 
      task.id === id ? { ...task, status: task.status === status ? "pending" : status } : task
    ));
  };

  const deleteTask = (id: string) => {
    setTasks(tasks.filter(task => task.id !== id));
  };

  const resetToDefaults = () => {
    setConfirmModal({
      show: true,
      title: "Vazifalarni tiklash",
      message: "Barcha vazifalarni o'chirib, standart 14 ta vazifani qayta yuklamoqchimisiz?",
      onConfirm: () => {
        const defaults = DEFAULT_DAILY_TASKS.map(text => ({
          id: crypto.randomUUID(),
          text,
          status: "pending" as TaskStatus,
          createdAt: Date.now()
        }));
        setTasks(defaults);
        setConfirmModal(prev => ({ ...prev, show: false }));
      }
    });
  };

  const endDay = () => {
    setConfirmModal({
      show: true,
      title: "Kun yakunlandi",
      message: "Bugunni yakunlab, barcha vazifalarni yangi kunga o'tkazmoqchimisiz? Bugungi natijalar umumiy statistikaga qo'shiladi.",
      onConfirm: () => {
        // Calculate current day stats
        const currentCompleted = tasks.filter(t => t.status === "completed").length;
        // Treat everything not completed as failed when ending the day
        const currentFailed = tasks.length - currentCompleted;
        const currentTotal = tasks.length;
        const currentPercentage = currentTotal === 0 ? 0 : Math.round((currentCompleted / currentTotal) * 100);

        const lastDayStats = {
          total: currentTotal,
          completed: currentCompleted,
          failed: currentFailed,
          percentage: currentPercentage,
          date: Date.now()
        };

        // Update lifetime stats, last day stats, and history
        setUserProfile(prev => {
          if (!prev) return null;
          const oldLifetime = prev.lifetimeStats || { totalTasks: 0, completedTasks: 0, failedTasks: 0, daysCount: 0 };
          const oldHistory = prev.history || [];
          
          const newHistoryItem = {
            date: lastDayStats.date,
            completed: lastDayStats.completed,
            total: lastDayStats.total,
            percentage: lastDayStats.percentage
          };

          const newProfile = {
            ...prev,
            lastDayStats: lastDayStats,
            history: [...oldHistory, newHistoryItem].slice(-30), // Keep last 30 days
            lifetimeStats: {
              totalTasks: oldLifetime.totalTasks + currentTotal,
              completedTasks: oldLifetime.completedTasks + currentCompleted,
              failedTasks: oldLifetime.failedTasks + currentFailed,
              daysCount: oldLifetime.daysCount + 1
            }
          };
          return newProfile;
        });

        // Reset tasks for the new day
        setTasks(prevTasks => prevTasks.map(t => ({ ...t, status: "pending" as TaskStatus })));
        setConfirmModal(prev => ({ ...prev, show: false }));
      }
    });
  };

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && currentUser) {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64 = event.target?.result as string;
        const storageRef = ref(storage, `avatars/${currentUser.uid}`);
        try {
          await uploadString(storageRef, base64, 'data_url');
          const url = await getDownloadURL(storageRef);
          setUserProfile(prev => prev ? { ...prev, photoURL: url } : null);
        } catch (error) {
          console.error("Upload error:", error);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser || !userProfile) return;
    
    try {
      await setDoc(doc(db, "users", currentUser.uid), {
        ...userProfile,
        name: editForm.name,
        phone: editForm.phone,
        lastUpdated: Date.now()
      }, { merge: true });
      
      setUserProfile(prev => prev ? { ...prev, name: editForm.name, phone: editForm.phone } : null);
      setIsEditingProfile(false);
    } catch (error) {
      console.error("Error updating profile:", error);
    }
  };

  const handleUpdateNotifications = async (enabled: boolean, sound: boolean) => {
    if (!currentUser || !userProfile) return;
    
    if (enabled && 'Notification' in window && Notification.permission !== "granted") {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        alert("Bildirishnomalarga ruxsat berilmadi!");
        return;
      }
    }

    const newNotifications = { enabled, sound };
    try {
      await setDoc(doc(db, "users", currentUser.uid), {
        ...userProfile,
        notifications: newNotifications,
        lastUpdated: Date.now()
      }, { merge: true });
      
      setUserProfile(prev => prev ? { ...prev, notifications: newNotifications } : null);
    } catch (error) {
      console.error("Error updating notifications:", error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F5F0] flex items-center justify-center">
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
          className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full"
        />
      </div>
    );
  }

  if (!currentUser || !userProfile) {
    return (
      <div className="min-h-screen bg-[#F5F5F0] flex items-center justify-center p-6 font-sans">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-white rounded-[2.5rem] p-8 shadow-xl shadow-primary/10 border border-gray-100"
        >
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl bg-primary text-white mb-4 shadow-lg shadow-primary/20">
              <LayoutDashboard size={32} />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 serif">Assalamu Alaykum!</h1>
            <div className="text-gray-500 mt-3 space-y-1">
              <p className="text-primary font-bold text-sm tracking-tight">INTIZOM by husan_ali_muhammad</p>
              <p className="text-sm font-medium">ilovasiga XUSH KELIBSIZ!</p>
            </div>
          </div>

          {!currentUser ? (
            <button
              onClick={handleContinue}
              className="w-full bg-primary text-white font-bold py-4 rounded-2xl flex items-center justify-center gap-3 hover:bg-primary/90 active:scale-95 transition-all shadow-lg shadow-primary/20"
            >
              Davom etish <ArrowRight size={20} />
            </button>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">To'liq ism</label>
                <div className="relative">
                  <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input
                    type="text"
                    placeholder="Ismingizni kiriting"
                    value={regForm.name}
                    onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                    className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-4 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:bg-white transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">Telefon raqam</label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input
                    type="tel"
                    placeholder="+998 90 123 45 67"
                    value={regForm.phone}
                    onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                    className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-4 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:bg-white transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">Email</label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input
                    type="email"
                    placeholder="example@mail.com"
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-4 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:bg-white transition-all"
                  />
                </div>
              </div>

              {regError && (
                <motion.p 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-red-500 text-sm font-medium text-center"
                >
                  {regError}
                </motion.p>
              )}

              <button
                type="submit"
                className="w-full bg-primary text-white font-bold py-4 rounded-2xl mt-4 flex items-center justify-center gap-2 hover:bg-primary/90 active:scale-95 transition-all shadow-lg shadow-primary/20"
              >
                Ro'yxatdan o'tish <ArrowRight size={20} />
              </button>
            </form>
          )}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F5F0] text-[#1C1C1C] font-sans selection:bg-primary-light/30 pb-24">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-[#1e5c41] px-6 py-4 shadow-xl overflow-hidden border-b border-[#C8A951]/30">
        {/* Rich Oriental Pattern Overlay */}
        <div className="absolute inset-0 opacity-20 pointer-events-none" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23C8A951' fill-opacity='0.4'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
          backgroundSize: '30px 30px'
        }} />
        {/* Gradient Overlay for depth */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/10 to-transparent pointer-events-none" />
        
        <div className="flex items-center justify-between max-w-md mx-auto relative z-10">
          <div className="flex items-center gap-3">
            {/* 3D-like Logo Container */}
            <div className="relative h-14 w-14 rounded-2xl flex items-center justify-center shadow-[inset_0_2px_4px_rgba(255,255,255,0.3),0_4px_8px_rgba(0,0,0,0.4)] bg-gradient-to-br from-[#C8A951] to-[#9a8035] border border-[#e2c775]">
              <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0IiBoZWlnaHQ9IjQiPgo8cmVjdCB3aWR0aD0iNCIgaGVpZ2h0PSI0IiBmaWxsPSIjZmZmIiBmaWxsLW9wYWNpdHk9IjAuMSIvPgo8L3N2Zz4=')] opacity-30 rounded-2xl mix-blend-overlay"></div>
              <div className="relative flex items-center justify-center drop-shadow-md">
                <MosqueIcon size={28} color="#1e5c41" />
                <div className="absolute -top-2 -right-2 drop-shadow-sm">
                  <Moon size={16} className="text-white fill-white" />
                </div>
              </div>
            </div>
            <div>
              <h1 className="text-lg font-black tracking-wide text-white font-sans uppercase drop-shadow-md">Mo'minning Intizomi</h1>
              <div className="flex items-center gap-2 mt-0.5">
                <div className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_5px_#C8A951] animate-pulse" />
                <p className="text-[10px] text-[#e2c775] font-bold uppercase tracking-[0.2em] drop-shadow-sm">
                  {formatDateUz(new Date())}
                </p>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="relative group">
              <img 
                src={userProfile.photoURL || `https://ui-avatars.com/api/?name=${userProfile.name}&background=random`} 
                alt="Avatar" 
                className="w-10 h-10 rounded-2xl object-cover border-2 border-white/30 shadow-md transition-transform group-hover:scale-105"
              />
              <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-accent border-2 border-primary rounded-full shadow-sm" />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto px-6 pt-6">
        {activeTab === "tasks" && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* Motivational Book Banner */}
            <div className="relative w-full bg-[#FDFBF7] rounded-r-xl rounded-l-sm shadow-[4px_4px_10px_rgba(0,0,0,0.05)] border border-[#E8DCC4] border-l-8 border-l-[#1e5c41] mb-6 overflow-hidden">
              {/* Book Pages Effect (Bottom edge) */}
              <div className="absolute bottom-0 left-0 right-0 h-2 bg-[repeating-linear-gradient(to_right,#E8DCC4,#E8DCC4_1px,#FDFBF7_1px,#FDFBF7_3px)] opacity-60" />
              {/* Book Pages Effect (Right edge) */}
              <div className="absolute top-0 bottom-0 right-0 w-2 bg-[repeating-linear-gradient(to_bottom,#E8DCC4,#E8DCC4_1px,#FDFBF7_1px,#FDFBF7_3px)] opacity-60" />
              
              {/* Inner shadow for depth near the spine */}
              <div className="absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-black/[0.05] to-transparent pointer-events-none" />

              {/* Background Mosque */}
              <div className="absolute inset-0 flex items-center justify-center opacity-[0.06] pointer-events-none">
                <MosqueIcon size={140} color="#1e5c41" />
              </div>

              {/* Content */}
              <div className="relative z-10 p-6 text-center pb-8 pt-8 pl-8">
                <h2 className="text-3xl font-black text-[#1e5c41] serif tracking-widest mb-2 drop-shadow-sm">BISMILLAH!</h2>
                <p className="text-[#1e5c41]/80 font-bold text-sm uppercase tracking-wider">Alloh kuch quvvat bersin!</p>
              </div>
            </div>

            {/* Progress Card */}
            <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
              <div className="flex justify-between items-end mb-4">
                <div>
                  <span className="text-3xl font-bold text-gray-900 serif">{stats.percentage}%</span>
                  <p className="text-sm text-gray-500 font-medium">Bugungi natija</p>
                </div>
                <div className="text-right">
                  <span className="text-sm font-semibold text-primary bg-primary/10 px-3 py-1 rounded-full">
                    {stats.completed}/{stats.total} bajarildi
                  </span>
                </div>
              </div>
              <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                <motion.div 
                  className="h-full bg-primary"
                  initial={{ width: 0 }}
                  animate={{ width: `${stats.percentage}%` }}
                  transition={{ duration: 0.8, ease: "easeOut" }}
                />
              </div>
            </div>

            {/* Add Task Input */}
            <div className="relative group">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addTask()}
                placeholder="Yangi vazifa qo'shing..."
                className="w-full bg-white border border-gray-200 rounded-2xl px-5 py-4 pr-14 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-sm placeholder:text-gray-400"
              />
              <button 
                onClick={addTask}
                className="absolute right-2 top-1/2 -translate-y-1/2 h-10 w-10 bg-primary text-white rounded-xl flex items-center justify-center hover:bg-primary/90 transition-colors active:scale-95"
              >
                <Plus size={20} />
              </button>
            </div>

            {/* Task List */}
            <div className="space-y-3">
              <AnimatePresence mode="popLayout">
                {tasks.length === 0 ? (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="py-12 text-center"
                  >
                    <div className="inline-flex items-center justify-center h-16 w-16 rounded-full bg-gray-50 text-gray-300 mb-4">
                      <Clock size={32} />
                    </div>
                    <p className="text-gray-500 font-medium">Hozircha vazifalar yo'q</p>
                    <button 
                      onClick={resetToDefaults}
                      className="mt-4 text-primary text-sm font-bold hover:underline flex items-center justify-center gap-2 mx-auto"
                    >
                      <RefreshCw size={14} /> Standart 14 ta vazifani yuklash
                    </button>
                  </motion.div>
                ) : (
                  tasks.map((task) => (
                    <motion.div
                      key={task.id}
                      layout
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95, x: -20 }}
                      className={`group flex items-center gap-3 bg-white p-4 rounded-2xl border transition-all ${
                        task.status === "completed" ? "border-green-100 bg-green-50/30" : 
                        task.status === "failed" ? "border-red-100 bg-red-50/30" : 
                        "border-gray-100 shadow-sm"
                      }`}
                    >
                      <span className={`flex-grow font-medium text-[15px] transition-all ${
                        task.status === "completed" ? "text-green-700 line-through opacity-60" : 
                        task.status === "failed" ? "text-red-700 line-through opacity-60" : 
                        "text-gray-700"
                      }`}>
                        {task.text}
                      </span>

                      <div className="flex items-center gap-1">
                        <button 
                          onClick={() => setTaskStatus(task.id, "completed")}
                          className={`h-9 w-9 rounded-xl flex items-center justify-center transition-all ${
                            task.status === "completed" 
                              ? "bg-green-600 text-white shadow-md shadow-green-200" 
                              : "bg-gray-50 text-gray-400 hover:bg-green-50 hover:text-green-600"
                          }`}
                          title="Bajardim"
                        >
                          <Check size={18} />
                        </button>
                        <button 
                          onClick={() => setTaskStatus(task.id, "failed")}
                          className={`h-9 w-9 rounded-xl flex items-center justify-center transition-all ${
                            task.status === "failed" 
                              ? "bg-red-600 text-white shadow-md shadow-red-200" 
                              : "bg-gray-50 text-gray-400 hover:bg-red-50 hover:text-red-600"
                          }`}
                          title="Bajarmadim"
                        >
                          <XCircle size={18} />
                        </button>
                      </div>
                    </motion.div>
                  ))
                )}
              </AnimatePresence>
              
              {tasks.length > 0 && (
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    if (stats.completed + stats.failed < stats.total) {
                      setConfirmModal({
                        show: true,
                        title: "Diqqat!",
                        message: "Kunni yakunlash uchun barcha vazifalarni belgilash (bajarilgan yoki bajarilmagan) majburiy!",
                        onConfirm: () => setConfirmModal(prev => ({ ...prev, show: false }))
                      });
                      return;
                    }
                    endDay();
                  }}
                  className={`w-full mt-6 p-5 rounded-3xl font-bold shadow-lg flex items-center justify-center gap-3 transition-all ${
                    stats.completed + stats.failed === stats.total 
                      ? "bg-primary text-white shadow-primary/20" 
                      : "bg-gray-200 text-gray-500 cursor-not-allowed"
                  }`}
                >
                  <Moon size={20} />
                  <span>Bugunni yakunlash</span>
                </motion.button>
              )}
              
              <a 
                href="https://t.me/husan_ali_muhammad"
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full text-center mt-6 mb-2 text-[10px] text-gray-400 font-bold uppercase tracking-widest hover:text-primary transition-colors"
              >
                powered by husan_ali_muhammad
              </a>
            </div>
          </motion.div>
        )}

        {activeTab === "community" && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold text-gray-900 serif">Reyting</h2>
                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-1">Top 50 foydalanuvchi</p>
              </div>
              <div className="h-14 w-14 bg-accent/10 text-accent rounded-2xl flex items-center justify-center shadow-sm">
                <Trophy size={28} />
              </div>
            </div>

            {/* User's Own Stats in Community */}
            {(() => {
              const userRankIndex = communityUsers.findIndex(u => u.id === currentUser?.uid);
              const userRank = userRankIndex !== -1 ? userRankIndex + 1 : "50+";
              const total = userProfile?.lifetimeStats?.totalTasks || 0;
              const completed = userProfile?.lifetimeStats?.completedTasks || 0;
              const failed = userProfile?.lifetimeStats?.failedTasks || 0;
              const percentage = total ? Math.round((completed / total) * 100) : 0;

              return (
                <div className="bg-white rounded-[2rem] p-5 shadow-sm border border-gray-100 mb-8">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                        <UserIcon size={20} />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Sizning natijangiz</p>
                        <p className="text-lg font-bold text-gray-900">{userRank}-o'rin</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Foiz</p>
                      <p className="text-lg font-bold text-primary">{percentage}%</p>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-gray-50 p-3 rounded-2xl flex items-center justify-between">
                      <div>
                        <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-1">Bajarilgan</p>
                        <p className="text-lg font-bold text-gray-900">{completed}</p>
                      </div>
                      <CheckCircle2 size={18} className="text-green-500 opacity-50" />
                    </div>
                    <div className="bg-gray-50 p-3 rounded-2xl flex items-center justify-between">
                      <div>
                        <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-1">Bajarilmagan</p>
                        <p className="text-lg font-bold text-gray-900">{failed}</p>
                      </div>
                      <XCircle size={18} className="text-red-500 opacity-50" />
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="space-y-3">
              {communityUsers.map((u, idx) => (
                <motion.div 
                  key={u.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className={`relative bg-white p-4 rounded-[2rem] border border-gray-100 shadow-sm flex items-center gap-4 transition-all hover:shadow-md ${
                    u.email === currentUser?.email ? 'ring-2 ring-primary ring-offset-2' : ''
                  }`}
                >
                  <div className="flex items-center justify-center w-8 h-8 rounded-full bg-gray-50 font-mono text-xs font-bold text-gray-400">
                    #{idx + 1}
                  </div>
                  <div className="relative">
                    <img 
                      src={u.photoURL || `https://ui-avatars.com/api/?name=${u.name}&background=random`} 
                      alt={u.name} 
                      className="w-12 h-12 rounded-full object-cover border-2 border-white shadow-sm"
                    />
                    {idx < 3 && (
                      <div className={`absolute -top-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shadow-lg ${
                        idx === 0 ? 'bg-accent' : idx === 1 ? 'bg-gray-400' : 'bg-orange-400'
                      }`}>
                        {idx === 0 ? "🥇" : idx === 1 ? "🥈" : "🥉"}
                      </div>
                    )}
                  </div>
                  <div className="flex-grow">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-gray-900 text-sm truncate max-w-[120px]">{u.name}</h3>
                      {u.email === currentUser?.email && (
                        <span className="text-[8px] bg-primary text-white px-2 py-0.5 rounded-full font-bold uppercase tracking-tighter">Siz</span>
                      )}
                    </div>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="flex-grow h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <motion.div 
                            initial={{ width: 0 }}
                            animate={{ width: `${u.lifetimeStats?.totalTasks ? Math.round((u.lifetimeStats.completedTasks / u.lifetimeStats.totalTasks) * 100) : 0}%` }}
                            className={`h-full ${idx === 0 ? 'bg-accent' : 'bg-primary'}`}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-primary">
                          {u.lifetimeStats?.totalTasks ? Math.round((u.lifetimeStats.completedTasks / u.lifetimeStats.totalTasks) * 100) : 0}%
                        </span>
                      </div>
                    </div>
                    <div className="text-right min-w-[60px]">
                      <p className="text-xs font-bold text-gray-900">{u.lifetimeStats?.completedTasks || 0}</p>
                      <p className="text-[8px] text-gray-400 font-bold uppercase">Jami Bajarildi</p>
                    </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}

        {activeTab === "stats" && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* Today's Stats */}
            <div>
              <div className="flex items-center justify-between mb-3 px-1">
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">
                  {stats.completed + stats.failed > 0 ? "Bugungi natijalar" : "Oxirgi natijalar"}
                </h3>
                {stats.completed + stats.failed === 0 && userProfile?.lastDayStats && (
                  <span className="text-[10px] font-bold text-accent uppercase tracking-tighter bg-accent/10 px-2 py-0.5 rounded-full">
                    Kecha
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-sm text-center">
                  <p className="text-xl font-bold text-gray-900">
                    {stats.completed + stats.failed > 0 ? stats.total : (userProfile?.lastDayStats?.total || stats.total)}
                  </p>
                  <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">Jami</p>
                </div>
                <div className="bg-green-50 p-4 rounded-3xl border border-green-100 shadow-sm text-center">
                  <p className="text-xl font-bold text-green-600">
                    {stats.completed + stats.failed > 0 ? stats.completed : (userProfile?.lastDayStats?.completed || 0)}
                  </p>
                  <p className="text-[10px] text-green-700 font-bold uppercase tracking-wider">Bajardim</p>
                </div>
                <div className="bg-red-50 p-4 rounded-3xl border border-red-100 shadow-sm text-center">
                  <p className="text-xl font-bold text-red-600">
                    {stats.completed + stats.failed > 0 ? stats.failed : (userProfile?.lastDayStats?.failed || 0)}
                  </p>
                  <p className="text-[10px] text-red-700 font-bold uppercase tracking-wider">Bajarmadim</p>
                </div>
              </div>
            </div>

            {/* Last Day Stats */}
            {userProfile?.lastDayStats && (
              <div>
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3 px-1">Oxirgi yakunlangan kun</h3>
                <div className="bg-white rounded-[2rem] p-5 border border-gray-100 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                        <Clock size={16} />
                      </div>
                      <span className="text-xs font-bold text-gray-900">
                        {formatDateUz(userProfile.lastDayStats.date)}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-primary bg-primary/10 px-3 py-1 rounded-full">
                      {userProfile.lastDayStats.percentage}% natija
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="text-center p-2 bg-gray-50 rounded-2xl">
                      <p className="text-sm font-bold text-gray-900">{userProfile.lastDayStats.total}</p>
                      <p className="text-[8px] text-gray-400 font-bold uppercase">Jami</p>
                    </div>
                    <div className="text-center p-2 bg-green-50 rounded-2xl">
                      <p className="text-sm font-bold text-green-600">{userProfile.lastDayStats.completed}</p>
                      <p className="text-[8px] text-green-700 font-bold uppercase">Bajarildi</p>
                    </div>
                    <div className="text-center p-2 bg-red-50 rounded-2xl">
                      <p className="text-sm font-bold text-red-600">{userProfile.lastDayStats.failed}</p>
                      <p className="text-[8px] text-red-700 font-bold uppercase">Bajarilmadi</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Lifetime Stats */}
            <div>
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3 px-1">Umumiy natijalar</h3>
              <div className="bg-white rounded-[2rem] p-6 border border-gray-100 shadow-sm space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                      <Calendar size={20} />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">Jami kunlar</p>
                      <p className="text-lg font-bold text-gray-900">{userProfile?.lifetimeStats?.daysCount || 0} kun</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">O'rtacha</p>
                    <p className="text-lg font-bold text-primary">
                      {userProfile?.lifetimeStats?.totalTasks 
                        ? Math.round((userProfile.lifetimeStats.completedTasks / userProfile.lifetimeStats.totalTasks) * 100) 
                        : 0}%
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-gray-50 p-4 rounded-2xl flex items-center justify-between">
                    <div>
                      <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-1">Bajarilgan</p>
                      <p className="text-xl font-bold text-gray-900">{userProfile?.lifetimeStats?.completedTasks || 0}</p>
                    </div>
                    <TrendingUp size={20} className="text-green-500 opacity-50" />
                  </div>
                  <div className="bg-gray-50 p-4 rounded-2xl flex items-center justify-between">
                    <div>
                      <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-1">Bajarilmagan</p>
                      <p className="text-xl font-bold text-gray-900">{userProfile?.lifetimeStats?.failedTasks || 0}</p>
                    </div>
                    <TrendingDown size={20} className="text-red-500 opacity-50" />
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
              <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2 serif">
                <TrendingUp size={18} className="text-primary" />
                Haftalik tahlil
              </h3>
              <div className="h-48 w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={weeklyChartData}>
                    <defs>
                      <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2E7D5B" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#2E7D5B" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis 
                      dataKey="day" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 10, fontWeight: 700, fill: '#94a3b8' }}
                      dy={10}
                    />
                    <YAxis hide domain={[0, 100]} />
                    <Tooltip 
                      contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                      labelStyle={{ fontWeight: 700, color: '#1e293b' }}
                    />
                    <Area 
                      type="monotone" 
                      dataKey="value" 
                      stroke="#2E7D5B" 
                      strokeWidth={3}
                      fillOpacity={1} 
                      fill="url(#colorValue)" 
                      animationDuration={1500}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <p className="text-[10px] text-gray-400 font-bold text-center mt-4 uppercase tracking-widest">
                Oxirgi 7 kunlik natijalar tahlili
              </p>
            </div>

            <div className="bg-primary p-6 rounded-3xl text-white shadow-lg shadow-primary/20">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="font-bold text-lg serif">Premiumga o'ting</h3>
                  <p className="text-primary-light text-sm mt-1">Cheksiz vazifalar va chuqur tahlillar</p>
                </div>
                <Award size={32} className="text-primary-light/50" />
              </div>
              <button className="w-full bg-white text-primary font-bold py-3 rounded-2xl hover:bg-gray-50 transition-colors">
                Obuna bo'lish
              </button>
            </div>
          </motion.div>
        )}

        {activeTab === "settings" && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {isEditingProfile ? (
              <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-bold text-gray-900 serif">Profilni tahrirlash</h2>
                  <button onClick={() => setIsEditingProfile(false)} className="text-gray-400 hover:text-gray-600">
                    <XCircle size={24} />
                  </button>
                </div>
                
                <div className="text-center mb-6">
                  <div className="relative inline-block group">
                    <img 
                      src={userProfile.photoURL || `https://ui-avatars.com/api/?name=${userProfile.name}&background=random`} 
                      alt="Profile" 
                      className="w-24 h-24 rounded-full object-cover border-4 border-gray-50 mx-auto"
                    />
                    <button 
                      onClick={() => fileInputRef.current?.click()}
                      className="absolute bottom-0 right-0 p-2 bg-primary text-white rounded-full shadow-lg hover:bg-primary/90 transition-all active:scale-90"
                    >
                      <Camera size={16} />
                    </button>
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      onChange={handleAvatarUpload} 
                      className="hidden" 
                      accept="image/*"
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-2">Rasmni o'zgartirish uchun bosing</p>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">To'liq ism</label>
                    <div className="relative">
                      <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input
                        type="text"
                        value={editForm.name}
                        onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-4 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:bg-white transition-all"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">Telefon raqam</label>
                    <div className="relative">
                      <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input
                        type="tel"
                        value={editForm.phone}
                        onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-4 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:bg-white transition-all"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-primary text-white font-bold py-4 rounded-2xl mt-6 flex items-center justify-center gap-2 hover:bg-primary/90 active:scale-95 transition-all shadow-lg shadow-primary/20"
                  >
                    Saqlash
                  </button>
                </form>
              </div>
            ) : (
              <>
                <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 text-center">
                  <div className="relative inline-block group">
                    <img 
                      src={userProfile.photoURL || `https://ui-avatars.com/api/?name=${userProfile.name}&background=random`} 
                      alt="Profile" 
                      className="w-24 h-24 rounded-full object-cover border-4 border-gray-50 mx-auto"
                    />
                  </div>
                  <h2 className="text-xl font-bold text-gray-900 mt-4 serif">{userProfile.name}</h2>
                  <p className="text-sm text-gray-500">{userProfile.email}</p>
                  <p className="text-xs text-gray-400 mt-1">{userProfile.phone}</p>
                </div>

                <div className="bg-white rounded-3xl overflow-hidden shadow-sm border border-gray-100">
                  <button 
                    onClick={() => {
                      setEditForm({ name: userProfile.name, phone: userProfile.phone });
                      setIsEditingProfile(true);
                    }}
                    className="w-full flex items-center justify-between p-5 hover:bg-gray-50 transition-colors border-b border-gray-50"
                  >
                    <div className="flex items-center gap-4">
                      <div className="p-2 bg-primary/10 text-primary rounded-xl">
                        <UserIcon size={20} />
                      </div>
                      <span className="font-bold text-gray-700">Profilni tahrirlash</span>
                    </div>
                    <ChevronRight size={20} className="text-gray-300" />
                  </button>
                  <button 
                    onClick={() => setShowNotificationSettings(true)}
                    className="w-full flex items-center justify-between p-5 hover:bg-gray-50 transition-colors border-b border-gray-50"
                  >
                <div className="flex items-center gap-4">
                  <div className="p-2 bg-purple-50 text-purple-600 rounded-xl">
                    <Settings size={20} />
                  </div>
                  <span className="font-bold text-gray-700">Bildirishnomalar</span>
                </div>
                <ChevronRight size={20} className="text-gray-300" />
              </button>
              <a href="tel:+998884474441" className="w-full flex items-center justify-between p-5 hover:bg-gray-50 transition-colors border-b border-gray-50">
                <div className="flex items-center gap-4">
                  <div className="p-2 bg-accent/10 text-accent rounded-xl">
                    <AlertCircle size={20} />
                  </div>
                  <span className="font-bold text-gray-700">Yordam markazi</span>
                </div>
                <ChevronRight size={20} className="text-gray-300" />
              </a>
              <button 
                onClick={handleLogout}
                className="w-full flex items-center justify-between p-5 hover:bg-red-50 transition-colors text-red-600"
              >
                <div className="flex items-center gap-4">
                  <div className="p-2 bg-red-100 rounded-xl">
                    <LogOut size={20} />
                  </div>
                  <span className="font-bold">Chiqish</span>
                </div>
              </button>
            </div>
            </>
            )}
          </motion.div>
        )}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-[#1e5c41] border-t border-[#C8A951]/30 px-6 py-4 z-30 shadow-[0_-10px_20px_rgba(0,0,0,0.15)] overflow-hidden">
        {/* Rich Oriental Pattern Overlay */}
        <div className="absolute inset-0 opacity-20 pointer-events-none" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23C8A951' fill-opacity='0.4'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
          backgroundSize: '30px 30px'
        }} />
        {/* Gradient Overlay for depth */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent pointer-events-none" />
        
        <div className="max-w-md mx-auto flex justify-between items-center relative z-10">
          <NavButton 
            active={activeTab === "tasks"} 
            onClick={() => setActiveTab("tasks")} 
            icon={<LayoutDashboard size={24} />} 
            label="ASOSIY" 
          />
          <NavButton 
            active={activeTab === "community"} 
            onClick={() => setActiveTab("community")} 
            icon={<Users size={24} />} 
            label="Hamjamiyat" 
          />
          <NavButton 
            active={activeTab === "stats"} 
            onClick={() => setActiveTab("stats")} 
            icon={<TrendingUp size={24} />} 
            label="Statistika" 
          />
          <NavButton 
            active={activeTab === "settings"} 
            onClick={() => setActiveTab("settings")} 
            icon={<Settings size={24} />} 
            label="Sozlamalar" 
          />
        </div>
      </nav>

      {/* Notification Settings Modal */}
      <AnimatePresence>
        {showNotificationSettings && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowNotificationSettings(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-xs bg-white rounded-[2rem] p-6 shadow-2xl"
            >
              <h3 className="text-lg font-bold text-gray-900 mb-4 serif">Bildirishnomalar</h3>
              
              <div className="space-y-4 mb-6">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-gray-700">Eslatmalar (Bomdod)</span>
                  <button 
                    onClick={() => handleUpdateNotifications(!userProfile?.notifications?.enabled, userProfile?.notifications?.sound ?? true)}
                    className={`w-12 h-6 rounded-full transition-colors relative ${userProfile?.notifications?.enabled ? 'bg-primary' : 'bg-gray-200'}`}
                  >
                    <div className={`w-5 h-5 rounded-full bg-white absolute top-0.5 transition-all ${userProfile?.notifications?.enabled ? 'left-6' : 'left-0.5'}`} />
                  </button>
                </div>
                
                {userProfile?.notifications?.enabled && (
                  <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                    <span className="text-sm font-bold text-gray-700">Ovozli eslatma</span>
                    <button 
                      onClick={() => handleUpdateNotifications(true, !userProfile?.notifications?.sound)}
                      className={`w-12 h-6 rounded-full transition-colors relative ${userProfile?.notifications?.sound ? 'bg-primary' : 'bg-gray-200'}`}
                    >
                      <div className={`w-5 h-5 rounded-full bg-white absolute top-0.5 transition-all ${userProfile?.notifications?.sound ? 'left-6' : 'left-0.5'}`} />
                    </button>
                  </div>
                )}
              </div>

              <button 
                onClick={() => setShowNotificationSettings(false)}
                className="w-full py-3 rounded-xl bg-gray-100 text-gray-700 font-bold text-sm hover:bg-gray-200 transition-colors"
              >
                Yopish
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Confirmation Modal */}
      <AnimatePresence>
        {confirmModal.show && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setConfirmModal(prev => ({ ...prev, show: false }))}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-xs bg-white rounded-[2rem] p-6 shadow-2xl"
            >
              <h3 className="text-lg font-bold text-gray-900 mb-2 serif">{confirmModal.title}</h3>
              <p className="text-sm text-gray-500 mb-6">{confirmModal.message}</p>
              <div className="flex gap-3">
                <button 
                  onClick={() => setConfirmModal(prev => ({ ...prev, show: false }))}
                  className="flex-1 py-3 rounded-xl bg-gray-100 text-gray-700 font-bold text-sm hover:bg-gray-200 transition-colors"
                >
                  Yo'q
                </button>
                <button 
                  onClick={confirmModal.onConfirm}
                  className="flex-1 py-3 rounded-xl bg-primary text-white font-bold text-sm hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20"
                >
                  Ha
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NavButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <button 
      onClick={onClick}
      className={`flex flex-col items-center gap-1 transition-all ${active ? "text-accent" : "text-white/50 hover:text-white/80"}`}
    >
      <div className={`p-1 rounded-xl transition-all ${active ? "bg-white/10" : ""}`}>
        {icon}
      </div>
      <span className="text-[10px] font-bold uppercase tracking-wider">{label}</span>
      {active && (
        <motion.div 
          layoutId="nav-indicator"
          className="w-1 h-1 bg-accent rounded-full mt-0.5 shadow-[0_0_8px_rgba(200,169,81,0.8)]"
        />
      )}
    </button>
  );
}
