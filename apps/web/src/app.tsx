import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { Shell } from './shell/shell';
import { Login } from './pages/login';
import { Home } from './pages/home';
import { Robots } from './pages/robots';
import { RobotDetail } from './pages/robot';
import { Arena } from './pages/arena';
import { Matches } from './pages/matches';
import { MatchDetail } from './pages/match';
import { Rankings } from './pages/rankings';
import { Docs } from './pages/docs';
import { Profile } from './pages/profile';
import { BotPublic } from './pages/bot-public';
import { Teacher } from './pages/teacher';
import { NotFound } from './pages/notfound';

const Workshop = lazy(() => import('./pages/workshop'));

function Loading() {
  return (
    <div className="page">
      <div className="skeleton" style={{ height: 28, width: 220, marginBottom: 24 }} />
      <div className="skeleton" style={{ height: 420 }} />
    </div>
  );
}

export function App() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Loading />;
  if (!user) {
    if (location.pathname === '/login') return <Login />;
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return (
    <Routes>
      <Route element={<Shell />}>
        <Route path="/" element={<Home />} />
        <Route
          path="/workshop"
          element={
            <Suspense fallback={<Loading />}>
              <Workshop />
            </Suspense>
          }
        />
        <Route
          path="/workshop/:id"
          element={
            <Suspense fallback={<Loading />}>
              <Workshop />
            </Suspense>
          }
        />
        <Route path="/robots" element={<Robots />} />
        <Route path="/robots/:id" element={<RobotDetail />} />
        <Route path="/arena" element={<Arena />} />
        <Route path="/arena/:matchId" element={<Arena />} />
        <Route path="/matches" element={<Matches />} />
        <Route path="/matches/:id" element={<MatchDetail />} />
        <Route path="/rankings" element={<Rankings />} />
        <Route path="/bots/:id" element={<BotPublic />} />
        <Route path="/docs" element={<Docs />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/teacher" element={<Teacher />} />
        <Route path="/teacher/:classId" element={<Teacher />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
