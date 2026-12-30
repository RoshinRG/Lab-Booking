const iconModules = import.meta.glob("../../ICON/**/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
});

const normalize = (value) =>
  String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");

const iconByName = new Map(
  Object.entries(iconModules).map(([path, url]) => {
    const filename = path.split("/").pop().replace(/\.svg$/, "");
    const name = filename.replace(/^\d+-/, "").replace(/-/g, " ");
    return [normalize(name), url];
  }),
);

export function equipmentIconUrl(item) {
  return iconByName.get(normalize(item?.name));
}
