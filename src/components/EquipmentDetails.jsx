import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api, { errorText } from "../api";
import TableUI from "../utils/TableUI";
import { SkeletonRows } from "./LoadingSkeleton";

const when = (value) => new Date(value).toLocaleString();
const columns = [
  { key: "start_time", label: "From", render: when },
  { key: "end_time", label: "To", render: when },
  { key: "status", label: "Status" },
];

export default function EquipmentDetails() {
  const { id } = useParams();
  const [item, setItem] = useState(null);
  const [slots, setSlots] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.get("/equipment"), api.get(`/equipment/${id}/bookings`)])
      .then(([equipment, bookings]) => {
        const found = equipment.data.data.find((e) => String(e.id) === id);
        if (!found) return setError("Equipment not found.");
        setItem(found);
        setSlots(bookings.data.data);
      })
      .catch((err) => setError(errorText(err)));
  }, [id]);

  return (
    <div className="container py-4">
      <Link to="/" className="btn btn-outline-secondary btn-sm mb-3">Back to equipment</Link>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {!error && !item && <SkeletonRows count={3} columns={2} />}
      {item && (
        <>
          <h1 className="h4">{item.name}</h1>
          <p className="text-secondary">{item.category}</p>
          <h2 className="h5">Booked slots</h2>
          <TableUI columns={columns} rows={slots} empty="No bookings yet. Every slot is free." />
        </>
      )}
    </div>
  );
}