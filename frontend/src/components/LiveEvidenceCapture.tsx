import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, MapContainer, TileLayer } from 'react-leaflet';
import { Camera, Check, MapPin, RotateCcw, ShieldAlert, VideoOff } from 'lucide-react';
import { request } from '../api';
import type { EvidenceMedia, Project } from '../types';
import './LiveEvidenceCapture.css';

type CapturedEvidence = {
  file: File;
  capturedAt: string;
  timeZone: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  captureReference: string;
};

function devicePosition() {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('This browser does not provide geolocation. Evidence upload is blocked because no authorized GPS alternative is configured.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, error => {
      const message = error.code === error.PERMISSION_DENIED
        ? 'Location permission was denied. Allow location access and capture again; GPS-free submission is not enabled.'
        : error.code === error.TIMEOUT
          ? 'The device location request timed out. Move to an open area and try again.'
          : 'The device could not determine a GPS location. Try again when location services are available.';
      reject(new Error(message));
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });
}

export function LiveEvidenceCapture({ project, onUploaded }: { project: Project; onUploaded?: (media: EvidenceMedia) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraMessage, setCameraMessage] = useState('');
  const [captured, setCaptured] = useState<CapturedEvidence | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const previewUrl = useMemo(() => captured ? URL.createObjectURL(captured.file) : '', [captured?.file]);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  useEffect(() => {
    if (!cameraOpen) return;
    let active = true;
    setCameraReady(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMessage('Live camera capture is unavailable in this browser. Use a supported browser on localhost or HTTPS.');
      return () => { active = false; };
    }
    void navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 }, height: { ideal: 1200 } } })
      .then(stream => {
        if (!active) { stream.getTracks().forEach(track => track.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setCameraMessage('');
      })
      .catch(reason => {
        if (!active) return;
        const name = reason instanceof DOMException ? reason.name : '';
        setCameraMessage(name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Camera permission was denied. Allow camera access in the browser and reopen the camera.'
          : 'No usable camera was found. Connect a webcam or use a supported mobile camera.');
      });
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [cameraOpen]);

  async function capture() {
    const video = videoRef.current;
    if (!video || video.videoWidth < 1 || video.videoHeight < 1) {
      setError('The camera preview is still starting. Wait for the preview and try again.');
      return;
    }
    setError('');
    setMessage('Reading device GPS and capturing the live camera frame…');
    try {
      const position = await devicePosition();
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('The browser could not prepare the camera frame.');
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) throw new Error('The browser could not capture the camera frame.');
      const capturedAt = new Date();
      setCaptured({
        file: new File([blob], `projectmitra-camera-${capturedAt.getTime()}.jpg`, { type: 'image/jpeg' }),
        capturedAt: capturedAt.toISOString(),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        captureReference: crypto.randomUUID()
      });
      setMessage('Live camera frame captured. Review its GPS and timestamp before upload.');
    } catch (reason) {
      setCaptured(null);
      setMessage('');
      setError(reason instanceof Error ? reason.message : 'Camera capture failed.');
    }
  }

  async function upload() {
    if (!captured) return;
    setBusy(true);
    setError('');
    setMessage('Uploading captured evidence…');
    const form = new FormData();
    form.append('file', captured.file, captured.file.name);
    form.append('projectId', project._id);
    form.append('capturedAt', captured.capturedAt);
    form.append('captureTimeZone', captured.timeZone);
    form.append('captureReference', captured.captureReference);
    form.append('captureMethod', 'BROWSER_CAMERA');
    form.append('latitude', String(captured.latitude));
    form.append('longitude', String(captured.longitude));
    form.append('locationAccuracy', String(captured.accuracy));
    try {
      const stored = await request<EvidenceMedia>('/media/upload', { method: 'POST', body: form });
      setCaptured(null);
      setMessage(`Evidence ${stored._id} saved as unverified. SHA-256: ${stored.imageHash || 'stored by server'}.`);
      onUploaded?.(stored);
    } catch (reason) {
      setMessage('');
      setError(reason instanceof Error ? reason.message : 'Evidence upload failed.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="live-evidence-capture">
    <div className="live-capture-title"><div><span className="eyebrow"><Camera size={14} /> LIVE SITE EVIDENCE</span><h3>Capture construction evidence</h3><p>Only frames captured directly from this live camera can be uploaded here. Gallery and file selection are unavailable.</p></div></div>
    <div className="live-capture-project"><strong>{project.name}</strong><span>{project.location.district}, {project.location.state}</span></div>
    {!cameraOpen && <button type="button" className="btn btn-primary" onClick={() => { setError(''); setCameraMessage('Requesting camera permission…'); setCameraOpen(true); }}><Camera size={16} /> Open live camera</button>}
    {cameraOpen && <div className="live-camera-stage">
      <video ref={videoRef} autoPlay playsInline muted aria-label="Live construction-site camera preview" onLoadedMetadata={() => setCameraReady(true)} />
      {!cameraReady && !cameraMessage && <span className="live-camera-overlay">Starting live preview…</span>}
      {cameraMessage && <div className="live-camera-message"><VideoOff size={20} /><span>{cameraMessage}</span></div>}
    </div>}
    {cameraOpen && <div className="toolbar live-capture-actions"><button type="button" className="btn btn-primary" disabled={!cameraReady || busy} onClick={() => void capture()}><Camera size={16} /> Capture frame + GPS</button><button type="button" className="btn" disabled={busy} onClick={() => { setCameraOpen(false); setCaptured(null); }}><VideoOff size={16} /> Close camera</button></div>}
    {captured && <div className="live-evidence-review">
      <img src={previewUrl} alt="Captured construction evidence awaiting confirmation" />
      <div className="live-evidence-details"><span className="eyebrow">REVIEW BEFORE UPLOAD</span><div className="detail-grid"><span>Project</span><strong>{project.name}</strong><span>Device GPS</span><strong>{captured.latitude.toFixed(6)}, {captured.longitude.toFixed(6)}</strong><span>GPS accuracy</span><strong>±{Math.round(captured.accuracy)} m</strong><span>Captured at</span><strong>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium', timeZone: captured.timeZone }).format(new Date(captured.capturedAt))} ({captured.timeZone})</strong><span>Capture reference</span><strong className="capture-reference">{captured.captureReference}</strong></div>
        <div className="capture-map-preview"><MapContainer key={captured.captureReference} center={[captured.latitude, captured.longitude]} zoom={15} scrollWheelZoom={false} dragging={false} zoomControl={false} doubleClickZoom={false} touchZoom={false}><TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/><CircleMarker center={[captured.latitude, captured.longitude]} radius={8} pathOptions={{ color: '#d5ad63', fillColor: '#123d34', fillOpacity: 0.9 }} /></MapContainer></div>
        <p className="small muted">The map preview places the device coordinates on OpenStreetMap. Project location metadata above is separate; this browser does not reverse-geocode a street address.</p>
        <div className="toolbar"><button type="button" className="btn" disabled={busy} onClick={() => { setCaptured(null); setMessage('Retake the frame and request GPS again.'); }}><RotateCcw size={15} /> Retake</button><button type="button" className="btn btn-primary" disabled={busy} onClick={() => void upload()}><Check size={15} /> {busy ? 'Uploading…' : 'Confirm and upload'}</button></div>
      </div>
    </div>}
    {error && <div className="notice error live-capture-notice" role="alert"><ShieldAlert size={16} /> {error}</div>}
    {message && <div className={`notice live-capture-notice ${message.includes('saved as unverified') ? '' : 'warning'}`} role="status"><MapPin size={16} /> {message}</div>}
    <div className="live-capture-caveat">A browser camera frame and device location are recorded as submitted evidence, not independent proof of image integrity or GPS authenticity. Uploads remain unverified until an authorized review.</div>
  </section>;
}
