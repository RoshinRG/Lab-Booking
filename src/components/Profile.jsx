import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { errorText } from "../api";
import FormUI from "../utils/FormUI";

const fields = [
  { name: "current_password", label: "Current password", type: "password" },
  { name: "new_password", label: "New password", type: "password", minLength: 8 },
];
const yearLabel = (year) => ({
  1: "1st year",
  2: "2nd year",
  3: "3rd year",
  4: "4th year",
}[year] || "Not provided");

export default function Profile() {
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api.get("/profile")
      .then(({ data }) => setUser(data))
      .catch((err) => setError(errorText(err)));
  }, []);

  const changePassword = async (values) => {
    setDone(false);
    await api.put("/profile", values);
    setDone(true);
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    navigate("/login");
  };

  return (
    <div className="container py-4 profile-page">
      <Link to="/" className="btn btn-outline-secondary btn-sm mb-3">Back to equipment</Link>
      <h1 className="h4 mb-3">Profile</h1>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {user && (
        <ul className="list-group mb-4">
          <li className="list-group-item">Name: {user.name}</li>
          <li className="list-group-item">Email: {user.email}</li>
          <li className="list-group-item">Role: {user.role}</li>
          {user.role === "student" && (
            <>
              <li className="list-group-item">Department: {user.department || "Not provided"}</li>
              <li className="list-group-item">Year: {yearLabel(user.year)}</li>
            </>
          )}
        </ul>
      )}
      <h2 className="h5">Change password</h2>
      {done && <div className="alert alert-success" role="alert">Password changed.</div>}
      <FormUI fields={fields} submitLabel="Change password" onSubmit={changePassword} />
      <button type="button" className="btn btn-outline-danger mt-3" onClick={logout}>Log out</button>
    </div>
  );
}