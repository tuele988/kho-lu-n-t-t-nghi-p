import { Navigate } from 'react-router-dom';

function RequireAuth({ children }) {
  const isAuthenticated = !!localStorage.getItem('token');
  return isAuthenticated ? children : <Navigate to="/admin/login" replace />;
}

export default RequireAuth;