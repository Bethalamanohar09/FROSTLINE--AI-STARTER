import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import AuthFlowPage from './auth/AuthFlowPage';
import ProtectedRoute from './auth/ProtectedRoute';
import LandingPage from './components/LandingPage';
import Workspace from './components/Workspace';

export default function App() {
  return <Routes>
    <Route path="/" element={<LandingRoute />} />
    <Route path="/auth/sign-in" element={<AuthFlowPage />} />
    <Route path="/auth/sign-up" element={<AuthFlowPage initialScreen="sign-up" />} />
    <Route element={<ProtectedRoute />}><Route path="/app/*" element={<Workspace />} /></Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}

function LandingRoute() {
  const navigate = useNavigate();
  return <LandingPage
    onExplore={() => navigate('/auth/sign-in')}
    onSignIn={() => navigate('/auth/sign-in')}
    onRegister={() => navigate('/auth/sign-up')}
  />;
}
