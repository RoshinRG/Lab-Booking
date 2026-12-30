import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api, { errorText } from "../api";
import { money, staffDateTime } from "../utils/staffFormat";
import { SkeletonRows } from "./LoadingSkeleton";

export default function FineBill() {
  const { id } = useParams();
  const [fine, setFine] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    api.get(`/fines/${id}`)
      .then(({ data }) => { if (current) setFine(data); })
      .catch((err) => { if (current) setError(errorText(err)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [id]);

  return (
    <main className="container py-4">
      <div className="d-flex justify-content-between mb-3 no-print">
        <Link to="/fines" className="btn btn-outline-secondary btn-sm">Back to fines</Link>
        {fine && <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>Print bill</button>}
      </div>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {loading && <SkeletonRows count={4} columns={2} />}
      {!loading && !error && !fine && <p className="text-secondary">Bill not found.</p>}

      {fine && (
        <article className="card fine-bill">
          <header className="card-header fine-bill-heading d-flex flex-wrap justify-content-between align-items-center gap-2 p-4">
            <div>
              <p className="text-secondary small text-uppercase fw-bold mb-1">Lab Reserve</p>
              <h1 className="h4 mb-0">Damage bill #{fine.id}</h1>
            </div>
            <span className={`badge text-bg-${fine.status === "paid" ? "success" : "danger"}`}>
              {fine.status.toUpperCase()}
            </span>
          </header>
          <div className="card-body p-4">
            <dl className="row mb-4">
              <dt className="col-sm-4 text-secondary fw-normal">Student</dt><dd className="col-sm-8">{fine.student}</dd>
              <dt className="col-sm-4 text-secondary fw-normal">Equipment</dt><dd className="col-sm-8">{fine.equipment}</dd>
              <dt className="col-sm-4 text-secondary fw-normal">Issued</dt><dd className="col-sm-8">{staffDateTime(fine.issued_at)}</dd>
              <dt className="col-sm-4 text-secondary fw-normal">Return condition</dt><dd className="col-sm-8">{fine.condition || "–"}</dd>
              <dt className="col-sm-4 text-secondary fw-normal">Damage type</dt><dd className="col-sm-8">{fine.damage_type}</dd>
              <dt className="col-sm-4 text-secondary fw-normal">Details</dt><dd className="col-sm-8">{fine.description || "–"}</dd>
              <dt className="col-sm-4 text-secondary fw-normal">Bill date</dt><dd className="col-sm-8">{staffDateTime(fine.created_at)}</dd>
            </dl>
            <div className="d-flex justify-content-between fs-5 fw-semibold border-top pt-3">
              <span>{fine.status === "paid" ? "Amount paid" : "Amount due"}</span>
              <span>{money(fine.amount)}</span>
            </div>
            {fine.status === "paid" && (
              <div className="mt-4 p-3 rounded bg-light">
                <div className="fw-semibold">Payment receipt</div>
                <div className="small text-secondary">
                  Paid by {fine.payment_method?.toUpperCase()} on {staffDateTime(fine.paid_at)} · {fine.receipt_no}
                </div>
              </div>
            )}
          </div>
        </article>
      )}
    </main>
  );
}
