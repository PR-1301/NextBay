import { useEffect, useRef } from "react";
import L from "leaflet";
import { useApp } from "../context/useApp";
import { TIER_COLORS } from "../lib/parts";

function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
}

export function LeafletMap({
  center = [21.1102, 78.9939],
  zoom = 14,
  holders = [],
  selectedHolderId = null,
  onSelectHolder = null,
  pickerMode = false,
  onPickLocation = null,
  height = "280px",
}) {
  const { t } = useApp();
  const youLabel = t.dash.legend.self;
  const tierNames = t.up.tiers;
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const pickerMarkerRef = useRef(null);
  const initialConfigRef = useRef({ center, zoom, pickerMode });
  const onPickRef = useRef(onPickLocation);

  useEffect(() => {
    onPickRef.current = onPickLocation;
  }, [onPickLocation]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const { center: initCenter, zoom: initZoom, pickerMode: initPicker } = initialConfigRef.current;

    const map = L.map(containerRef.current, {
      center: initCenter,
      zoom: initZoom,
      zoomControl: false,
    });
    map.attributionControl.setPrefix(false);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap contributors",
    }).addTo(map);

    L.control.zoom({ position: "bottomright" }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    if (initPicker) {
      const pinIcon = L.divIcon({
        className: "custom-pin",
        html: `<div style="width:20px;height:20px;border-radius:9999px;background:#F28C28;border:3px solid #fff;box-shadow:0 0 16px rgba(242, 140, 40,0.85);"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });
      const marker = L.marker(initCenter, { icon: pinIcon, draggable: true }).addTo(map);
      pickerMarkerRef.current = marker;

      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        onPickRef.current?.(pos.lat, pos.lng);
      });

      map.on("click", (e) => {
        marker.setLatLng(e.latlng);
        onPickRef.current?.(e.latlng.lat, e.latlng.lng);
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group || pickerMode) return;

    group.clearLayers();

    // Requesting unit center marker
    const centerIcon = L.divIcon({
      className: "req-center-pin",
      html: `<div style="position:relative;width:22px;height:22px;display:flex;align-items:center;justify-content:center;">
        <span style="position:absolute;width:36px;height:36px;border-radius:9999px;background:rgba(239, 90, 90,0.28);border:1px solid rgba(239, 90, 90,0.6);"></span>
        <span style="width:14px;height:14px;border-radius:9999px;background:#EF5A5A;border:2.5px solid #fff;box-shadow:0 0 12px rgba(239, 90, 90,0.9);"></span>
      </div>`,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });

    L.marker(center, { icon: centerIcon })
      .bindPopup(`<strong>${escapeHtml(youLabel)}</strong>`)
      .addTo(group);

    holders.forEach((h, idx) => {
      const isSelected = h.id === selectedHolderId;
      const color = h.isOpen ? TIER_COLORS[h.matchType] || "#8A96AD" : "#64748b";

      const holderIcon = L.divIcon({
        className: "holder-pin",
        html: `<div style="
          width:${isSelected ? 32 : 26}px;
          height:${isSelected ? 32 : 26}px;
          border-radius:9999px;
          background:${color};
          color:#0B1428;
          font-weight:700;
          font-size:12px;
          display:flex;
          align-items:center;
          justify-content:center;
          border:2.5px solid ${isSelected ? "#ffffff" : "#0B1428"};
          box-shadow:0 4px 14px rgba(0,0,0,0.6);
          transition:transform 0.2s ease;
        ">${idx + 1}</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      if (h.lat == null || h.lng == null) return;
      const marker = L.marker([h.lat, h.lng], { icon: holderIcon }).addTo(group);
      marker.bindPopup(
        `<div style="min-width:150px">
          <div style="font-weight:700;margin-bottom:2px">${escapeHtml(h.unitName)}</div>
          <div style="font-size:12px;color:#94a3b8">${escapeHtml(tierNames[h.matchType] || h.matchType)}${h.travelMin ? ` • ~${escapeHtml(h.travelMin)} min` : ""}</div>
        </div>`
      );
      marker.on("click", () => onSelectHolder?.(h.id));
    });
  }, [center, holders, selectedHolderId, pickerMode, onSelectHolder, youLabel, tierNames]);

  // Show every supplier when the list changes, without fighting the person's own zooming.
  const pointsKey = pickerMode ? "" : JSON.stringify([center, ...holders.filter((h) => h.lat != null).map((h) => [h.lat, h.lng])]);
  useEffect(() => {
    if (!mapRef.current || !pointsKey) return;
    const points = JSON.parse(pointsKey);
    if (points.length > 1) mapRef.current.fitBounds(points, { padding: [36, 36], maxZoom: 14, animate: false });
  }, [pointsKey]);

  return (
    <div
      className="dark-map-tiles"
      style={{
        height,
        width: "100%",
        borderRadius: "16px",
        overflow: "hidden",
        border: "1px solid rgba(255, 255, 255, 0.1)",
        position: "relative",
      }}
    >
      <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
    </div>
  );
}
