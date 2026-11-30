import { Routes, Route } from 'react-router-dom';
import App from '../App.jsx';
import LoginAdmin from '../admin/LoginAdmin.jsx';
import AdminDashboard from '../admin/AdminApp.jsx';
import RequireAuth from '../admin/RequireAuth.jsx';

function AppRoutes() {
  return (
    <Routes>
      <Route path="/*" element={<App />} />
      <Route path="/admin/login" element={<LoginAdmin />} />
      <Route
        path="/admin/*"
        element={
          <RequireAuth>
            <AdminDashboard />
          </RequireAuth>
        }
      />
    </Routes>
  );
}

export default AppRoutes;