import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import Home from "./components/Home";
import Login, { ResetPassword } from "./components/Login";
import Bookings from "./components/Bookings";
import Reports from "./components/Reports";
import ProtectedRoute from "./components/ProtectedRoute";
import EquipmentDetails from "./components/EquipmentDetails";
import ManageEquipment from "./components/ManageEquipment";
import Dashboard from "./components/Dashboard";
import Profile from "./components/Profile";
import Calendar from "./components/Calendar";
import Issues from "./components/Issues";
import Fines from "./components/Fines";
import FineBill from "./components/FineBill";
import "./App.css";
import { pageVariants } from "./utils/motion";

const page = (element, role) => <ProtectedRoute role={role}>{element}</ProtectedRoute>;
const isStaffPortal = import.meta.env.VITE_PORTAL === "staff";

const studentRoutes = (
  <>
    <Route path="/" element={page(<Home />, "student")} />
    <Route path="/equipment/:id" element={page(<EquipmentDetails />, "student")} />
    <Route path="/calendar" element={page(<Calendar />, "student")} />
    <Route path="/bookings" element={page(<Bookings />, "student")} />
    <Route path="/profile" element={page(<Profile />, "student")} />
    <Route path="/fines" element={page(<Fines />, "student")} />
    <Route path="/fines/:id" element={page(<FineBill />, "student")} />
  </>
);

const staffRoutes = (
  <>
    <Route path="/" element={page(<Dashboard />, "staff")} />
    <Route path="/dashboard" element={page(<Dashboard />, "staff")} />
    <Route path="/equipment/:id" element={page(<EquipmentDetails />, "staff")} />
    <Route path="/calendar" element={page(<Calendar />, "staff")} />
    <Route path="/bookings" element={page(<Bookings />, "staff")} />
    <Route path="/profile" element={page(<Profile />, "staff")} />
    <Route path="/fines" element={page(<Fines />, "staff")} />
    <Route path="/fines/:id" element={page(<FineBill />, "staff")} />
    <Route path="/issues" element={page(<Issues />, "staff")} />
    <Route path="/manage" element={page(<ManageEquipment />, "staff")} />
    <Route path="/reports" element={page(<Reports />, "staff")} />
  </>
);

function RoutedApp() {
  const location = useLocation();
  return (
    <>
      <Navbar />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div className="route-page" key={`${location.pathname}${location.search}`} variants={pageVariants} initial="initial" animate="animate" exit="exit">
          <Routes location={location}>
            <Route path="/login" element={<Login />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            {isStaffPortal ? staffRoutes : studentRoutes}
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </motion.div>
      </AnimatePresence>
    </>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <RoutedApp />
      </BrowserRouter>
    </MotionConfig>
  );
}