import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SleekSpinner } from './components/ui';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Onboarding from './pages/Onboarding';
import ClientDashboard from './pages/ClientDashboard';
import TrainerDashboard from './pages/TrainerDashboard';
import ClientProgram from './pages/ClientProgram';
import TrainerClients from './pages/TrainerClients';
import TrainerWorkouts from './pages/TrainerWorkouts';
import WorkoutBuilder from './pages/WorkoutBuilder';
import WorkoutDetail from './pages/WorkoutDetail';
import LiveMap from './pages/LiveMap';
import LogPage from './pages/LogPage';

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <SleekSpinner />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'client' && !user.onboarding_complete) return <Navigate to="/onboarding" replace />;
  return children;
}

function Dashboard() {
  const { user, loading } = useAuth();
  if (loading) return <SleekSpinner />;
  return user.role === 'trainer' ? <TrainerDashboard /> : <ClientDashboard />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
          <Route path="/workouts" element={<Protected><TrainerWorkouts /></Protected>} />
          <Route path="/clients" element={<Protected><TrainerClients /></Protected>} />
          <Route path="/clients/:id/program" element={<Protected><ClientProgram /></Protected>} />
          <Route path="/workouts/new" element={<Protected><WorkoutBuilder /></Protected>} />
          <Route path="/workouts/:id/edit" element={<Protected><WorkoutBuilder /></Protected>} />
          <Route path="/workouts/:id" element={<Protected><WorkoutDetail /></Protected>} />
          <Route path="/live" element={<Protected><LiveMap /></Protected>} />
          <Route path="/log" element={<Protected><LogPage /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
