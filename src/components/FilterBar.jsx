export default function FilterBar({ search, category, categories, onChange }) {
  return (
    <div className="row g-2 mb-3">
      <div className="col-md-8">
        <input
          type="search"
          className="form-control"
          placeholder="Search equipment"
          aria-label="Search equipment"
          value={search}
          onChange={(e) => onChange({ search: e.target.value })}
        />
      </div>
      <div className="col-md-4">
        <select
          className="form-select"
          aria-label="Filter by category"
          value={category}
          onChange={(e) => onChange({ category: e.target.value })}
        >
          <option value="">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
    </div>
  );
}