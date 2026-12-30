import { Navigate, useLocation } from "react-router-dom";

export default function ProtectedRoute({ role, children }) {
  const { pathname } = useLocation();
  const token = localStorage.getItem("token");

  if (!token) return <Navigate to="/login" replace state={{ from: pathname }} />;
  if (role && localStorage.getItem("role") !== role) {
    return <Navigate to="/login" replace state={{ portalAccessDenied: true }} />;
  }

  return children;
}