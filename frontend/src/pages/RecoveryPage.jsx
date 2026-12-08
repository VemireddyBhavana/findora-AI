import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  PackageCheck,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingSpinner from '../components/LoadingSpinner';
import { claimService } from '../services/claimService';
import { recoveryService } from '../services/recoveryService';
import { extractApiError } from '../services/api';
import { useToast } from '../context/ToastContext';

function formatCountdown(expiresAt) {
  if (!expiresAt) return '—';
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return 'Expired';
  const mins = Math.floor(diff / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return `${mins}m ${String(secs).padStart(2, '0')}s remaining`;
}

export default function RecoveryPage() {
  const { addToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const claimIdParam = searchParams.get('claimId');

  const [approvedClaims, setApprovedClaims] = useState([]);
  const [selectedClaim, setSelectedClaim] = useState(null);
  const [tokenStatus, setTokenStatus] = useState(null);
  // Raw token & QR stay strictly in React memory ONLY (never persisted to localStorage)
  const [issuedPass, setIssuedPass] = useState(null);

  const [manualToken, setManualToken] = useState('');
  const [preview, setPreview] = useState(null);
  const [handoverDone, setHandoverDone] = useState(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraNotice, setCameraNotice] = useState(null);
  const [cameras, setCameras] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [issuing, setIssuing] = useState(false);
  const [validating, setValidating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const mine = await claimService.listMyClaims();
      const eligible = (Array.isArray(mine) ? mine : []).filter((c) =>
        ['approved', 'recovery_ready', 'recovered'].includes(c.claim_status)
      );
      setApprovedClaims(eligible);

      const targetId = claimIdParam ? Number(claimIdParam) : eligible[0]?.id;
      const foundClaim = eligible.find((c) => c.id === targetId) || eligible[0] || null;
      setSelectedClaim(foundClaim);

      if (foundClaim) {
        const st = await recoveryService.getStatus(foundClaim.id);
        setTokenStatus(st);
      } else {
        setTokenStatus(null);
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to load recovery passes.'));
    } finally {
      setLoading(false);
    }
  }, [claimIdParam]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const expiryTarget = issuedPass?.expires_at || tokenStatus?.expires_at;
  const expiryText = tick >= 0 && expiryTarget ? formatCountdown(expiryTarget) : null;

  const handleIssueOrRegenerate = async (regenerate) => {
    if (!selectedClaim) return;
    setIssuing(true);
    try {
      const data = regenerate
        ? await recoveryService.regenerateToken(selectedClaim.id)
        : await recoveryService.generateToken(selectedClaim.id);
      setIssuedPass(data);
      const st = await recoveryService.getStatus(selectedClaim.id);
      setTokenStatus(st);
      addToast({
        type: 'success',
        title: regenerate ? 'Fresh QR Code Issued' : 'Recovery QR Code Generated',
        message: 'Present this single-use QR pass or token to the custodian during pickup.',
      });
    } catch (err) {
      addToast({ type: 'error', title: 'QR Generation Failed', message: extractApiError(err) });
    } finally {
      setIssuing(false);
    }
  };

  const handleRevoke = async () => {
    if (!selectedClaim) return;
    try {
      await recoveryService.revokeToken(selectedClaim.id);
      setIssuedPass(null);
      const st = await recoveryService.getStatus(selectedClaim.id);
      setTokenStatus(st);
      addToast({ type: 'info', title: 'Token Revoked', message: 'Previous QR code is now invalid.' });
    } catch (err) {
      addToast({ type: 'error', title: 'Revoke Failed', message: extractApiError(err) });
    }
  };

  const handleCopyToken = async () => {
    if (!issuedPass?.recovery_token) return;
    try {
      await navigator.clipboard.writeText(issuedPass.recovery_token);
      addToast({ type: 'success', title: 'Token Copied', message: 'Recovery token copied to clipboard.' });
    } catch {
      addToast({ type: 'warning', title: 'Copy Manually', message: 'Select and copy the token text directly.' });
    }
  };

  const handleStartCameraScan = async () => {
    setCameraNotice(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraNotice('Camera API unavailable in this browser. Upload a QR image or paste the token manually below.');
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices?.().catch(() => []);
      const videoInputs = (devices || []).filter((d) => d.kind === 'videoinput');
      setCameras(videoInputs);

      const videoConstraint = selectedDeviceId
        ? { deviceId: { exact: selectedDeviceId } }
        : { facingMode: 'environment' };
      const stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraint });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      const canvas = canvasRef.current || document.createElement('canvas');
      canvasRef.current = canvas;

      const scanLoop = async () => {
        if (!streamRef.current || !videoRef.current) return;
        const vid = videoRef.current;
        if (vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
          canvas.width = vid.videoWidth;
          canvas.height = vid.videoHeight;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imgData.data, imgData.width, imgData.height);
          if (decoded?.data) {
            setManualToken(decoded.data.trim());
            stopCamera();
            addToast({ type: 'success', title: 'QR Code Scanned', message: 'Token decoded via jsQR. Click Validate Token.' });
            return;
          }
        }
        if (streamRef.current) {
          requestAnimationFrame(scanLoop);
        }
      };
      requestAnimationFrame(scanLoop);
    } catch {
      setCameraNotice('Camera permission denied or unavailable. Upload a QR PNG image or use manual token entry below.');
      stopCamera();
    }
  };

  const handleDecodeQrImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraNotice(null);
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height);
        URL.revokeObjectURL(url);
        if (decoded?.data) {
          const tokenValue = decoded.data.trim();
          setManualToken(tokenValue);
          setValidating(true);
          try {
            const val = await recoveryService.validateToken(tokenValue);
            setPreview(val);
            addToast({ type: 'success', title: 'QR Image Decoded & Validated', message: `CLAIM-${val.claim_id} ready for handover confirmation.` });
          } catch (err) {
            setPreview(null);
            addToast({ type: 'error', title: 'QR Validation Failed', message: extractApiError(err) });
          } finally {
            setValidating(false);
          }
        } else {
          setCameraNotice('No valid QR code found in the selected image.');
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        setCameraNotice('Could not read the selected image file.');
      };
      img.src = url;
    } catch {
      setCameraNotice('QR image decoding failed.');
    } finally {
      e.target.value = '';
    }
  };

  const handleValidateToken = async (e) => {
    e.preventDefault();
    if (!manualToken.trim()) return;
    setValidating(true);
    setHandoverDone(null);
    try {
      const data = await recoveryService.validateToken(manualToken.trim());
      setPreview(data);
      addToast({
        type: 'success',
        title: `Valid Token (CLAIM-${data.claim_id})`,
        message: 'Inspect claimant & item details, then confirm physical handover.',
      });
    } catch (err) {
      setPreview(null);
      addToast({ type: 'error', title: 'Validation Failed', message: extractApiError(err) });
    } finally {
      setValidating(false);
    }
  };

  const handleConfirmHandover = async () => {
    if (!manualToken.trim()) return;
    setConfirming(true);
    try {
      const res = await recoveryService.confirmHandover(manualToken.trim());
      setHandoverDone(res);
      setPreview(null);
      setManualToken('');
      addToast({
        type: 'success',
        title: 'Item Recovered!',
        message: `CLAIM-${res.claim_id} and item reports are now marked Recovered.`,
      });
      await loadData();
    } catch (err) {
      addToast({ type: 'error', title: 'Handover Failed', message: extractApiError(err) });
    } finally {
      setConfirming(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading recovery passes & custodian scanner..." />;
  }

  return (
    <div className="space-y-6">
      {error && <ErrorState title="Recovery Load Error" message={error} onRetry={loadData} />}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: Approved Claimant QR Pass */}
        <Card
          title="My Approved Recovery QR Pass"
          subtitle="256-bit single-use credential stored in memory only (Cache-Control: no-store)"
          action={
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadData}>
              Refresh
            </Button>
          }
        >
          {approvedClaims.length === 0 ? (
            <EmptyState
              icon={QrCode}
              title="No Approved Recovery Claims"
              description="Once an authorized finder or administrator approves your verified claim, your secure QR collection pass can be generated here."
              action={
                <Link to="/app/claims">
                  <Button variant="outline" size="sm">
                    View Ownership Claims
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap gap-2">
                {approvedClaims.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setIssuedPass(null);
                      setSearchParams({ claimId: String(c.id) });
                    }}
                    className={`rounded-xl px-3 py-1.5 font-semibold ${
                      selectedClaim?.id === c.id
                        ? 'bg-violet-50 text-[#6D28D9] border border-violet-200'
                        : 'bg-[#F8FAFC] text-[#64748B]'
                    }`}
                  >
                    {c.claim_key} • {c.found_item?.item_name}
                  </button>
                ))}
              </div>

              {selectedClaim && (
                <div className="space-y-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#0F172A]">
                      {selectedClaim.claim_key} — {selectedClaim.found_item?.item_name}
                    </span>
                    <Badge variant={selectedClaim.claim_status === 'recovered' ? 'primary' : 'success'}>
                      {selectedClaim.claim_status}
                    </Badge>
                  </div>

                  {selectedClaim.storage_location && (
                    <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-900">
                      <strong>Collection Location:</strong> {selectedClaim.storage_location}
                    </p>
                  )}

                  {selectedClaim.claim_status === 'recovered' ? (
                    <div className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-indigo-900">
                      <PackageCheck className="h-4 w-4 shrink-0" />
                      <span>This item was securely recovered. Token has been permanently consumed.</span>
                    </div>
                  ) : issuedPass?.claim_id === selectedClaim.id ? (
                    <div className="space-y-3 text-center">
                      <img
                        src={issuedPass.qr_code_data_url}
                        alt="Secure Recovery QR Code"
                        className="mx-auto h-52 w-52 rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-sm"
                      />
                      <div className="flex items-center justify-center gap-2">
                        <Badge variant={expiryText === 'Expired' ? 'danger' : 'primary'}>
                          <Clock className="mr-1 inline h-3 w-3" />
                          {expiryText}
                        </Badge>
                      </div>
                      <div className="rounded-lg border border-[#E2E8F0] bg-white p-2.5 text-left">
                        <span className="text-[11px] font-semibold text-[#64748B]">
                          Manual Handover Token (share only with custodian at pickup):
                        </span>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <code className="break-all text-[11px] text-[#0F172A]">
                            {issuedPass.recovery_token}
                          </code>
                          <Button variant="outline" size="sm" icon={Copy} onClick={handleCopyToken}>
                            Copy
                          </Button>
                        </div>
                      </div>
                      <div className="flex flex-wrap justify-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          icon={RefreshCw}
                          loading={issuing}
                          onClick={() => handleIssueOrRegenerate(true)}
                        >
                          Regenerate QR Code
                        </Button>
                        <Button variant="outline" size="sm" icon={Trash2} onClick={handleRevoke}>
                          Revoke Token
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3 py-3 text-center">
                      <p className="text-[#64748B]">
                        {tokenStatus?.has_active_token
                          ? `An active hashed token (${tokenStatus.token_prefix}…) exists, but raw tokens are never persisted after refresh. Regenerate to revoke the previous code and display a fresh QR pass.`
                          : 'Generate your single-use cryptographic QR pass to collect this item.'}
                      </p>
                      <Button
                        variant="primary"
                        icon={QrCode}
                        loading={issuing}
                        onClick={() => handleIssueOrRegenerate(Boolean(tokenStatus?.has_active_token))}
                      >
                        {tokenStatus?.has_active_token ? 'Regenerate Fresh QR Code' : 'Generate Secure QR Code'}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </Card>

        {/* Right: Custodian / Finder / Admin Handover Validation */}
        <Card
          title="Custodian QR Scanner & Handover Validation"
          subtitle="For finders and administrators releasing physical items"
          action={<Badge variant="primary">Single-Use</Badge>}
        >
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {!cameraActive ? (
                <Button variant="outline" size="sm" icon={Camera} onClick={handleStartCameraScan}>
                  Scan QR with Camera
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={stopCamera}>
                  Stop Camera
                </Button>
              )}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50">
                <Upload className="h-3.5 w-3.5 text-[#6D28D9]" />
                Decode QR Image
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleDecodeQrImage}
                  className="hidden"
                />
              </label>
              {cameras.length > 1 && (
                <select
                  aria-label="Select camera"
                  value={selectedDeviceId}
                  onChange={(e) => setSelectedDeviceId(e.target.value)}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">Default Camera</option>
                  {cameras.map((cam, i) => (
                    <option key={cam.deviceId || i} value={cam.deviceId}>
                      {cam.label || `Camera ${i + 1}`}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {cameraActive && (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                aria-label="Live QR scanner camera feed"
                className="h-48 w-full rounded-xl border border-[#E2E8F0] bg-black object-cover"
              >
                <track kind="captions" src="data:text/vtt,WEBVTT" label="Silent camera stream" default />
              </video>
            )}
            {cameraNotice && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950">
                {cameraNotice}
              </p>
            )}

            <form onSubmit={handleValidateToken} className="space-y-3">
              <label htmlFor="recovery-token-input" className="block font-semibold text-[#0F172A]">
                Recovery Token
              </label>
              <input
                id="recovery-token-input"
                type="text"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder="Paste claimant recovery token..."
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 font-mono text-xs text-[#0F172A] outline-none focus:border-[#6D28D9]"
              />
              <Button
                type="submit"
                variant="outline"
                icon={KeyRound}
                loading={validating}
                disabled={!manualToken.trim()}
              >
                Validate Token (Preview Details)
              </Button>
            </form>

            {preview && (
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-950">
                    Token Valid — CLAIM-{preview.claim_id}
                  </span>
                  <Badge variant="success">Ready for Release</Badge>
                </div>
                <p className="text-[#0F172A]">
                  <strong>Item:</strong> {preview.item_name} ({preview.category})
                </p>
                <p className="text-[#0F172A]">
                  <strong>Approved Claimant:</strong> {preview.claimant_name} ({preview.claimant_email})
                </p>
                <p className="text-[#0F172A]">
                  <strong>Storage Location:</strong> {preview.storage_location}
                </p>
                <p className="text-[#64748B]">
                  <strong>Expires:</strong> {new Date(preview.expires_at).toLocaleString()}
                </p>
                <div className="flex items-start gap-2 rounded-lg bg-white/80 p-2.5 text-amber-900 border border-amber-200">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>Confirm claimant identity physically before releasing item. This action is atomic and final.</span>
                </div>
                <Button
                  variant="primary"
                  icon={CheckCircle2}
                  loading={confirming}
                  onClick={handleConfirmHandover}
                >
                  Confirm Physical Handover & Mark Recovered
                </Button>
              </div>
            )}

            {handoverDone && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-indigo-950">
                <p className="font-bold">Recovery Completed!</p>
                <p className="mt-1">
                  CLAIM-{handoverDone.claim_id}, LOST-{handoverDone.lost_item_id}, and FOUND-{handoverDone.found_item_id} are now marked <strong>Recovered</strong>.
                </p>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
