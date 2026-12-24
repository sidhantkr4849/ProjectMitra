import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink, Printer, QrCode as QrCodeIcon } from 'lucide-react';
import { api } from '../api';
import { QrCode } from './QrCode';
import { dateFmt, money } from '../utils/format';

export function PublicQrBoardPage() {
  const { id = '' } = useParams();
  const query = useQuery({ queryKey: ['public-qr-board', id], queryFn: () => api.publicQrBoard(id) });
  const boardUrl = useMemo(() => new URL('/qr-board/' + encodeURIComponent(id), window.location.origin).toString(), [id]);
  if (query.isLoading) return <div className="loading-screen">Loading public project board…</div>;
  if (query.isError) return <div className="citizen-page"><header className="public-header no-print"><Link className="brand public-brand" to="/citizen"><span className="brand-mark"><ArrowLeft size={17}/></span><strong>ProjectMitra · Public board</strong></Link><Link className="btn" to="/citizen">All public projects</Link></header><main className="land-section"><div className="notice error">This project board is unavailable or has not been published for public viewing.</div></main></div>;
  const board = query.data!;
  return <div className="citizen-page qr-board-page">
    <header className="public-header no-print"><Link className="brand public-brand" to="/citizen"><span className="brand-mark"><QrCodeIcon size={18}/></span><strong>ProjectMitra · Public board</strong></Link><div className="toolbar" style={{margin:0}}><Link className="btn" to={'/citizen/projects/' + board.projectId}><ExternalLink size={15}/> Project details</Link><button className="btn btn-primary qr-print-action" onClick={()=>window.print()}><Printer size={15}/> Print / Save PDF</button></div></header>
    <main className="land-section">
      <article className="qr-board-print card">
        <div className="qr-board-heading"><div><span className="project-id">{board.projectCode}</span><h1>{board.projectName}</h1><p>Public infrastructure progress board</p></div><div className="qr-board-code"><QrCode value={boardUrl}/><span>Scan for live updates</span></div></div>
        <div className="qr-board-fields"><div><span>Contractor</span><strong>{board.contractor}</strong></div><div><span>Sanctioned budget</span><strong>{money(board.sanctionedBudget)}</strong></div><div><span>Expected completion</span><strong>{dateFmt(board.deadline)}</strong></div><div><span>Latest verified progress</span><strong>{board.latestVerifiedProgress?board.latestVerifiedProgress.percentage.toFixed(1)+'%':'Not yet verified'}</strong>{board.latestVerifiedProgress&&<small>Verified {dateFmt(board.latestVerifiedProgress.capturedAt)}</small>}</div></div>
        <section className="qr-board-photo"><div><h2>Last verified photo</h2><p className="small muted">{board.lastVerifiedPhoto?dateFmt(board.lastVerifiedPhoto.capturedAt):'No publicly approved verified photo yet'}</p></div>{board.lastVerifiedPhoto&&<img src={board.lastVerifiedPhoto.url} alt={'Latest verified site photo, '+board.lastVerifiedPhoto.originalName}/>}</section>
        <footer className="qr-board-footer"><span>ProjectMitra public project record</span><span>Scan the QR code for current information</span></footer>
      </article>
    </main>
  </div>;
}
