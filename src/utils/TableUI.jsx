export default function TableUI({ columns, rows, rowKey = "id", actions, empty = "Nothing to show yet." }) {
  if (!rows.length) return <p className="text-secondary">{empty}</p>;

  return (
    <div className="table-responsive">
      <table className="table table-striped align-middle">
        <thead>
          <tr>
            {columns.map((c) => <th scope="col" key={c.key}>{c.label}</th>)}
            {actions && <th scope="col">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[rowKey]}>
              {columns.map((c) => (
                <td key={c.key}>{c.render ? c.render(row[c.key], row) : row[c.key]}</td>
              ))}
              {actions && <td>{actions(row)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}