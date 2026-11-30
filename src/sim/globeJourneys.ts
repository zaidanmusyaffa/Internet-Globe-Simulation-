import type { GlobeHubId, GlobeRouteId } from './globeData';
import type { PacketKind } from './networkEngine';

export type GlobeJourneyId =
  | 'searching'
  | 'browsing'
  | 'streaming'
  | 'download'
  | 'upload';

export interface GlobeJourneyStepDef {
  stepNumber: number;
  id: string;
  title: string;
  actionSummary: string;
  protocol: string;
  osiLayer: string;
  payloadInfo: string;
  focusHub: GlobeHubId;
  normalSegments: GlobeRouteId[];
  failoverSegments: GlobeRouteId[];
  packetKind: PacketKind;
  baseLatencyMs: number;
  failoverExtraLatencyMs: number;
  packetSpeed: number;
}

export interface GlobeJourneySpec {
  id: GlobeJourneyId;
  shortLabel: string;
  title: string;
  userAction: string;
  description: string;
  accentHex: string;
  targetExample: string;
  steps: GlobeJourneyStepDef[];
}

export interface GlobeJourneyLiveStatus {
  journeyId: GlobeJourneyId;
  activeStepIndex: number;
  stepProgress: number; // 0..1 within current step
  completedCycles: number;
  liveTotalLatencyMs: number;
  isFailoverActive: boolean;
  activeConditionLabel: string;
  activeRouteLabel: string;
}

export const GLOBE_JOURNEY_IDS: GlobeJourneyId[] = [
  'searching',
  'browsing',
  'streaming',
  'download',
  'upload',
];

export const GLOBE_JOURNEYS: Record<GlobeJourneyId, GlobeJourneySpec> = {
  searching: {
    id: 'searching',
    shortLabel: 'Searching',
    title: 'Pencarian Web (Search Engine)',
    userAction: 'Pengguna mengetik kata kunci di kotak pencarian dari Jakarta',
    description:
      'Menelusuri bagaimana query pencarian diterjemahkan DNS, diamankan TLS 1.3, diproses klaster indeks global di Data Center, hingga hasil SERP tampil di layar dalam hitungan milidetik.',
    accentHex: '#facc15',
    targetExample: 'GET /search?q=arsitektur+internet+global',
    steps: [
      {
        stepNumber: 1,
        id: 'search-dns',
        title: 'Resolusi DNS Anycast',
        actionSummary:
          'Perangkat di Jakarta mengirim kueri DNS melalui ISP & SGIX ke Resolver Anycast Tokyo (1.1.1.1) untuk memperoleh alamat IP mesin pencari.',
        protocol: 'DNS-over-HTTPS (UDP/443)',
        osiLayer: 'L7 Aplikasi · DNS',
        payloadInfo: 'Query A/AAAA search.example.com (74 B)',
        focusHub: 'tokyo',
        normalSegments: ['jkt-to-sgp', 'sgp-to-tyo'],
        failoverSegments: ['jkt-to-sgp', 'sgp-to-tyo'],
        packetKind: 'dns',
        baseLatencyMs: 38,
        failoverExtraLatencyMs: 0,
        packetSpeed: 0.72,
      },
      {
        stepNumber: 2,
        id: 'search-dns-ret',
        title: 'IP Tujuan Diterima & Handshake QUIC',
        actionSummary:
          'Alamat IP Data Center kembali ke Jakarta, lalu browser langsung membuka koneksi terenkripsi 0-RTT QUIC / TLS 1.3.',
        protocol: 'DNS Reply + QUIC / TLS 1.3',
        osiLayer: 'L4 Transport · Enkripsi',
        payloadInfo: 'IP 93.184.216.34 + ClientHello TLS 1.3',
        focusHub: 'singapore',
        normalSegments: ['tyo-to-sgp', 'sgp-to-jkt'],
        failoverSegments: ['tyo-to-sgp', 'sgp-to-jkt'],
        packetKind: 'dns',
        baseLatencyMs: 34,
        failoverExtraLatencyMs: 0,
        packetSpeed: 0.78,
      },
      {
        stepNumber: 3,
        id: 'search-transit',
        title: 'Pengiriman Query Lintas Samudra',
        actionSummary:
          'Paket kata kunci pencarian melintasi gerbang kabel bawah laut Singapura & Pasifik menuju Data Center Hyperscale di AS.',
        protocol: 'HTTP/3 GET · BGP-4 Transit',
        osiLayer: 'L3 Jaringan · Backbone',
        payloadInfo: 'GET /search?q=internet+global (480 B)',
        focusHub: 'sanjose',
        normalSegments: ['jkt-to-sgp', 'sgp-to-tyo', 'tyo-to-sjc', 'sjc-to-iad'],
        failoverSegments: ['jkt-to-sgp', 'sgp-to-leo', 'leo-to-iad'],
        packetKind: 'http',
        baseLatencyMs: 112,
        failoverExtraLatencyMs: 42,
        packetSpeed: 0.62,
      },
      {
        stepNumber: 4,
        id: 'search-index',
        title: 'Komputasi Indeks & Ranking Global',
        actionSummary:
          'Load Balancer Ashburn membagi kueri ke ratusan shard indeks untuk menyusun peringkat halaman paling relevan secara paralel.',
        protocol: 'gRPC Internal Fabric · Anycast LB',
        osiLayer: 'L7 Komputasi Cloud',
        payloadInfo: 'Distributed Index Lookup · 14.200 hasil',
        focusHub: 'ashburn',
        normalSegments: ['sjc-to-iad'],
        failoverSegments: ['leo-to-iad'],
        packetKind: 'http',
        baseLatencyMs: 26,
        failoverExtraLatencyMs: 10,
        packetSpeed: 0.85,
      },
      {
        stepNumber: 5,
        id: 'search-response',
        title: 'Pengiriman Hasil SERP ke Layar',
        actionSummary:
          'Halaman hasil pencarian terkompresi Brotli dikirim balik ke Jakarta dan langsung dirender browser pengguna.',
        protocol: 'HTTP/3 200 OK · Brotli',
        osiLayer: 'L7 Presentasi · Render',
        payloadInfo: 'HTML + JSON SERP (42 KB terkompresi)',
        focusHub: 'jakarta',
        normalSegments: ['iad-to-sjc', 'sjc-to-tyo', 'tyo-to-sgp', 'sgp-to-jkt'],
        failoverSegments: ['iad-to-leo', 'leo-to-sgp', 'sgp-to-jkt'],
        packetKind: 'response',
        baseLatencyMs: 96,
        failoverExtraLatencyMs: 38,
        packetSpeed: 0.68,
      },
    ],
  },

  browsing: {
    id: 'browsing',
    shortLabel: 'Browsing',
    title: 'Browsing Website Modern (HTTPS)',
    userAction: 'Membuka portal berita & aplikasi web interaktif di browser',
    description:
      'Memecah proses pemuatan halaman web modern: resolusi DNS, permintaan dokumen HTML ke server asal, serta pengambilan aset paralel (CSS, JS, gambar) dari Edge CDN terdekat.',
    accentHex: '#22d3ee',
    targetExample: 'https://portal.example.com/berita-terkini',
    steps: [
      {
        stepNumber: 1,
        id: 'browse-dns',
        title: 'DNS Lookup Domain Website',
        actionSummary:
          'Browser menerjemahkan nama domain portal.example.com menjadi alamat IP melalui Recursive DNS Resolver di Tokyo.',
        protocol: 'DNSSEC / UDP-53',
        osiLayer: 'L7 Aplikasi · DNS',
        payloadInfo: 'QUERY A portal.example.com',
        focusHub: 'tokyo',
        normalSegments: ['jkt-to-sgp', 'sgp-to-tyo'],
        failoverSegments: ['jkt-to-sgp', 'sgp-to-tyo'],
        packetKind: 'dns',
        baseLatencyMs: 36,
        failoverExtraLatencyMs: 0,
        packetSpeed: 0.74,
      },
      {
        stepNumber: 2,
        id: 'browse-tls',
        title: 'Sesi Aman TLS 1.3 & HTTP GET HTML',
        actionSummary:
          'Koneksi HTTPS terenkripsi meluncur menuju Origin Server di Ashburn untuk mengambil kerangka dokumen HTML utama.',
        protocol: 'TCP/HTTPS · TLS 1.3',
        osiLayer: 'L4–L6 Transport & Keamanan',
        payloadInfo: 'GET /index.html · Cipher AES-256-GCM',
        focusHub: 'ashburn',
        normalSegments: ['jkt-to-sgp', 'sgp-to-tyo', 'tyo-to-sjc', 'sjc-to-iad'],
        failoverSegments: ['jkt-to-sgp', 'sgp-to-fra', 'fra-to-lon', 'lon-to-iad'],
        packetKind: 'http',
        baseLatencyMs: 118,
        failoverExtraLatencyMs: 54,
        packetSpeed: 0.62,
      },
      {
        stepNumber: 3,
        id: 'browse-html',
        title: 'Dokumen HTML Utama Diterima',
        actionSummary:
          'Server mengirim dokumen HTML yang memuat daftar referensi skrip, stylesheet, font, dan gambar halaman.',
        protocol: 'HTTP/2 200 OK',
        osiLayer: 'L7 Aplikasi · HTML',
        payloadInfo: 'text/html; charset=utf-8 (28 KB)',
        focusHub: 'sanjose',
        normalSegments: ['iad-to-sjc', 'sjc-to-tyo', 'tyo-to-sgp', 'sgp-to-jkt'],
        failoverSegments: ['iad-to-lon', 'lon-to-fra', 'fra-to-sgp', 'sgp-to-jkt'],
        packetKind: 'response',
        baseLatencyMs: 104,
        failoverExtraLatencyMs: 48,
        packetSpeed: 0.68,
      },
      {
        stepNumber: 4,
        id: 'browse-cdn',
        title: 'Ambil Aset CSS/JS/Media dari Edge CDN',
        actionSummary:
          'Permintaan gambar & skrip diarahkan otomatis ke Edge Cache CDN terdekat di Singapura (SGIX) sehingga tidak perlu ke AS lagi.',
        protocol: 'HTTP/3 Multiplexing · Edge CDN',
        osiLayer: 'L7 Edge Delivery',
        payloadInfo: 'bundle.js + hero.webp (Cache HIT SG1)',
        focusHub: 'singapore',
        normalSegments: ['jkt-to-sgp', 'sgp-to-jkt'],
        failoverSegments: ['jkt-to-sgp', 'sgp-to-jkt'],
        packetKind: 'response',
        baseLatencyMs: 15,
        failoverExtraLatencyMs: 0,
        packetSpeed: 0.85,
      },
      {
        stepNumber: 5,
        id: 'browse-render',
        title: 'DOM & GPU Paint Selesai di Perangkat',
        actionSummary:
          'Seluruh aset selesai dirakit menjadi pohon DOM, layout dihitung, dan halaman web interaktif tampil sempurna di layar pengguna.',
        protocol: 'Browser Engine · Keep-Alive',
        osiLayer: 'L7 End-User Rendering',
        payloadInfo: 'First Contentful Paint · Sesi aktif',
        focusHub: 'jakarta',
        normalSegments: ['sgp-to-jkt'],
        failoverSegments: ['sgp-to-jkt'],
        packetKind: 'response',
        baseLatencyMs: 8,
        failoverExtraLatencyMs: 0,
        packetSpeed: 0.9,
      },
    ],
  },

  streaming: {
    id: 'streaming',
    shortLabel: 'Streaming',
    title: 'Streaming Video 4K Real-Time',
    userAction: 'Menonton siaran video 4K HDR secara kontinu (Adaptive Bitrate)',
    description:
      'Menunjukkan arsitektur pengiriman video modern: otorisasi manifest, replikasi origin ke Edge CDN Singapura, hingga aliran segmen video 2-detik HLS/MPEG-DASH tanpa buffering.',
    accentHex: '#34d399',
    targetExample: 'HLS / MPEG-DASH · 4K HDR 60fps (24 Mbps)',
    steps: [
      {
        stepNumber: 1,
        id: 'stream-manifest',
        title: 'Permintaan Playlist Manifest & DRM',
        actionSummary:
          'Pemutar video meminta berkas manifest (.m3u8 / .mpd) dan lisensi DRM ke server otorisasi di Data Center utama.',
        protocol: 'HTTPS / Widevine-FairPlay DRM',
        osiLayer: 'L7 Kontrol Streaming',
        payloadInfo: 'GET /master.m3u8 + License Token',
        focusHub: 'ashburn',
        normalSegments: ['jkt-to-sgp', 'sgp-to-tyo', 'tyo-to-sjc', 'sjc-to-iad'],
        failoverSegments: ['jkt-to-sgp', 'sgp-to-leo', 'leo-to-iad'],
        packetKind: 'http',
        baseLatencyMs: 115,
        failoverExtraLatencyMs: 44,
        packetSpeed: 0.64,
      },
      {
        stepNumber: 2,
        id: 'stream-origin',
        title: 'Replikasi Origin ke Edge CDN Regional',
        actionSummary:
          'Segmen video beresolusi 4K & 1080p disinkronkan dari Origin Media Cluster ke Node CDN berkapasitas tinggi di Singapura.',
        protocol: 'DWDM 400G · CDN Origin Pull',
        osiLayer: 'L3 Backbone Distribusi',
        payloadInfo: 'Video Chunk #104–#108 (AV1 / HEVC)',
        focusHub: 'tokyo',
        normalSegments: ['iad-to-sjc', 'sjc-to-tyo', 'tyo-to-sgp'],
        failoverSegments: ['iad-to-lon', 'lon-to-fra', 'fra-to-sgp'],
        packetKind: 'http',
        baseLatencyMs: 92,
        failoverExtraLatencyMs: 50,
        packetSpeed: 0.66,
      },
      {
        stepNumber: 3,
        id: 'stream-abr',
        title: 'Pengukuran Bandwidth & Adaptive Bitrate',
        actionSummary:
          'Algoritma ABR memantau kecepatan tautan Jakarta–Singapura secara real-time dan memilih profil bitrate optimal (4K 24 Mbps).',
        protocol: 'MPEG-DASH / HLS ABR',
        osiLayer: 'L7 Adaptasi Kualitas',
        payloadInfo: 'Profil 2160p60 · Buffer Target 12 detik',
        focusHub: 'singapore',
        normalSegments: ['jkt-to-sgp'],
        failoverSegments: ['jkt-to-sgp'],
        packetKind: 'dns',
        baseLatencyMs: 14,
        failoverExtraLatencyMs: 6,
        packetSpeed: 0.86,
      },
      {
        stepNumber: 4,
        id: 'stream-chunks',
        title: 'Aliran Segmen Video Kontinu via QUIC',
        actionSummary:
          'Potongan video 2-detik mengalir beruntun dari Edge Singapura menuju perangkat pengguna melalui kabel laut B2JS.',
        protocol: 'HTTP/3 (QUIC) · Media Chunks',
        osiLayer: 'L4 Transport Cepat',
        payloadInfo: 'seg-0104.m4s (6.2 MB / segmen)',
        focusHub: 'singapore',
        normalSegments: ['sgp-to-jkt'],
        failoverSegments: ['sgp-to-jkt'],
        packetKind: 'response',
        baseLatencyMs: 16,
        failoverExtraLatencyMs: 0,
        packetSpeed: 0.82,
      },
      {
        stepNumber: 5,
        id: 'stream-playback',
        title: 'Dekode Hardware & Pemutaran Mulus',
        actionSummary:
          'Buffer audio-video terisi stabil di perangkat Jakarta; decoder GPU memutar video 4K 60fps tanpa jeda sambil memuat segmen berikutnya.',
        protocol: 'AV1 / HEVC Hardware Decode',
        osiLayer: 'L7 Playback Real-Time',
        payloadInfo: 'Buffer Health 100% · 0 Dropped Frames',
        focusHub: 'jakarta',
        normalSegments: ['sgp-to-jkt'],
        failoverSegments: ['sgp-to-jkt'],
        packetKind: 'response',
        baseLatencyMs: 12,
        failoverExtraLatencyMs: 0,
        packetSpeed: 0.88,
      },
    ],
  },

  download: {
    id: 'download',
    shortLabel: 'Download',
    title: 'Download File Besar (Multi-Stream)',
    userAction: 'Mengunduh berkas instalasi 1.2 GB dari Cloud Mirror Global',
    description:
      'Memperlihatkan cara protokol TCP BBR memecah berkas besar menjadi jutaan paket MTU 1460 byte, menjaga keandalan urutan lewat ACK, hingga verifikasi integritas SHA-256.',
    accentHex: '#38bdf8',
    targetExample: 'installer-suite-v4.iso (1.24 GB · Multi-Range)',
    steps: [
      {
        stepNumber: 1,
        id: 'dl-request',
        title: 'Inisiasi Unduhan & Pemilihan Mirror',
        actionSummary:
          'Klien mengirim HTTP GET dengan header Range ke gerbang Anycast untuk memilih server mirror tercepat lintas Eropa/AS.',
        protocol: 'HTTPS GET · Byte-Range',
        osiLayer: 'L7 Aplikasi · Mirror',
        payloadInfo: 'Range: bytes=0-1331439861',
        focusHub: 'frankfurt',
        normalSegments: ['jkt-to-sgp', 'sgp-to-fra'],
        failoverSegments: ['jkt-to-sgp', 'sgp-to-leo'],
        packetKind: 'http',
        baseLatencyMs: 84,
        failoverExtraLatencyMs: 28,
        packetSpeed: 0.68,
      },
      {
        stepNumber: 2,
        id: 'dl-bbr',
        title: 'Kalibrasi TCP BBR & Window Scaling',
        actionSummary:
          'Server mirror meningkatkan Congestion Window (cwnd) bertahap memanfaatkan algoritma TCP BBR agar kapasitas fiber terpakai maksimal.',
        protocol: 'TCP BBRv2 · Window Scaling',
        osiLayer: 'L4 Kontrol Kongesti',
        payloadInfo: 'MSS 1460 B · Throughput 320 Mbps',
        focusHub: 'london',
        normalSegments: ['fra-to-lon', 'lon-to-iad'],
        failoverSegments: ['leo-to-iad'],
        packetKind: 'dns',
        baseLatencyMs: 42,
        failoverExtraLatencyMs: 18,
        packetSpeed: 0.72,
      },
      {
        stepNumber: 3,
        id: 'dl-stream',
        title: 'Transfer Paket Paralel Lintas Kabel Laut',
        actionSummary:
          'Ribuan paket data berukuran 1460 byte dikirim bersamaan melintasi kabel bawah laut menuju Singapura dan Jakarta.',
        protocol: 'TCP Bulk Transfer · DWDM Fiber',
        osiLayer: 'L3–L4 Transmisi Massal',
        payloadInfo: 'Chunk 1–8 Paralel · 1460 B/paket',
        focusHub: 'singapore',
        normalSegments: ['iad-to-sjc', 'sjc-to-tyo', 'tyo-to-sgp', 'sgp-to-jkt'],
        failoverSegments: ['iad-to-lon', 'lon-to-fra', 'fra-to-sgp', 'sgp-to-jkt'],
        packetKind: 'response',
        baseLatencyMs: 122,
        failoverExtraLatencyMs: 46,
        packetSpeed: 0.64,
      },
      {
        stepNumber: 4,
        id: 'dl-ack',
        title: 'SACK Konfirmasi & Koreksi Paket Hilang',
        actionSummary:
          'Perangkat penerima mengirim sinyal Selective ACK (SACK) untuk memastikan setiap blok byte tiba dalam urutan presisi tanpa korup.',
        protocol: 'TCP SACK · Checksum Verify',
        osiLayer: 'L4 Reliabilitas Paket',
        payloadInfo: 'ACK Seq #948210 · Packet Loss 0.00%',
        focusHub: 'singapore',
        normalSegments: ['jkt-to-sgp', 'sgp-to-tyo'],
        failoverSegments: ['jkt-to-sgp', 'sgp-to-fra'],
        packetKind: 'dns',
        baseLatencyMs: 36,
        failoverExtraLatencyMs: 22,
        packetSpeed: 0.78,
      },
      {
        stepNumber: 5,
        id: 'dl-verify',
        title: 'Penggabungan Blok & Validasi SHA-256',
        actionSummary:
          'Seluruh segmen digabungkan menjadi file utuh di disk lokal Jakarta dan lolos validasi kriptografi SHA-256.',
        protocol: 'SHA-256 Integrity · Disk Write',
        osiLayer: 'L7 Penyimpanan Lokal',
        payloadInfo: '1.24 GB Lengkap · Hash Valid',
        focusHub: 'jakarta',
        normalSegments: ['sgp-to-jkt'],
        failoverSegments: ['sgp-to-jkt'],
        packetKind: 'response',
        baseLatencyMs: 10,
        failoverExtraLatencyMs: 0,
        packetSpeed: 0.9,
      },
    ],
  },

  upload: {
    id: 'upload',
    shortLabel: 'Upload',
    title: 'Upload File & Replikasi Cloud',
    userAction: 'Mengunggah proyek video 450 MB ke Cloud Storage Global',
    description:
      'Memvisualisasikan perjalanan data arah naik (uplink): pemecahan multipart & enkripsi di perangkat, transit ke Object Storage utama, hingga geo-replikasi ke benua lain.',
    accentHex: '#a78bfa',
    targetExample: 'PUT /bucket/project-master.mp4 (450 MB Multipart)',
    steps: [
      {
        stepNumber: 1,
        id: 'up-chunk',
        title: 'Multipart Chunking & Enkripsi TLS',
        actionSummary:
          'Aplikasi di Jakarta memecah file 450 MB menjadi potongan 8 MB, mengenkripsi dengan TLS 1.3, lalu membuka koneksi uplink ke SGIX.',
        protocol: 'HTTPS Multipart PUT · TLS 1.3',
        osiLayer: 'L6–L7 Persiapan Uplink',
        payloadInfo: '57 Part × 8 MB · AES-256-GCM',
        focusHub: 'jakarta',
        normalSegments: ['jkt-to-sgp'],
        failoverSegments: ['jkt-to-sgp'],
        packetKind: 'http',
        baseLatencyMs: 16,
        failoverExtraLatencyMs: 0,
        packetSpeed: 0.82,
      },
      {
        stepNumber: 2,
        id: 'up-transit',
        title: 'Uplink Lintas Samudra ke Cloud Storage',
        actionSummary:
          'Setiap potongan file mengalir naik melewati jaringan tulang punggung fiber internasional menuju Object Storage di US-East.',
        protocol: 'HTTP/2 Upload Stream · BGP',
        osiLayer: 'L3–L4 Transit Global',
        payloadInfo: 'Upload Stream Part #1–#57 -> Ashburn',
        focusHub: 'sanjose',
        normalSegments: ['jkt-to-sgp', 'sgp-to-tyo', 'tyo-to-sjc', 'sjc-to-iad'],
        failoverSegments: ['jkt-to-sgp', 'sgp-to-leo', 'leo-to-iad'],
        packetKind: 'http',
        baseLatencyMs: 124,
        failoverExtraLatencyMs: 48,
        packetSpeed: 0.62,
      },
      {
        stepNumber: 3,
        id: 'up-ingest',
        title: 'Penulisan Terdistribusi & Erasure Coding',
        actionSummary:
          'Klaster Storage Ashburn memverifikasi ETag tiap part dan menyimpannya dengan skema Erasure Coding di banyak rak server.',
        protocol: 'S3-Compatible Object Commit',
        osiLayer: 'L7 Cloud Storage Engine',
        payloadInfo: 'CompleteMultipartUpload · 99.999999999% Durability',
        focusHub: 'ashburn',
        normalSegments: ['sjc-to-iad'],
        failoverSegments: ['leo-to-iad'],
        packetKind: 'dns',
        baseLatencyMs: 28,
        failoverExtraLatencyMs: 8,
        packetSpeed: 0.85,
      },
      {
        stepNumber: 4,
        id: 'up-replicate',
        title: 'Geo-Replikasi Lintas Benua (Eropa)',
        actionSummary:
          'Untuk ketahanan bencana, salinan file otomatis direplikasi melewati kabel bawah laut Transatlantik MAREA menuju Frankfurt (Eropa).',
        protocol: 'Async Cross-Region Replication',
        osiLayer: 'L3–L7 Redundansi Global',
        payloadInfo: 'Replikasi Ashburn -> London -> Frankfurt',
        focusHub: 'frankfurt',
        normalSegments: ['iad-to-lon', 'lon-to-fra'],
        failoverSegments: ['iad-to-lon', 'lon-to-fra'],
        packetKind: 'failover',
        baseLatencyMs: 86,
        failoverExtraLatencyMs: 0,
        packetSpeed: 0.7,
      },
      {
        stepNumber: 5,
        id: 'up-confirm',
        title: 'Konfirmasi 201 Created & Tautan Aktif',
        actionSummary:
          'Cloud Storage mengirim status 201 Created bersama tautan berbagi aman kembali ke perangkat pengguna di Jakarta.',
        protocol: 'HTTPS 201 Created · JSON Metadata',
        osiLayer: 'L7 Konfirmasi Klien',
        payloadInfo: 'URL Cloud Siap Dibagikan · Sinkronisasi Selesai',
        focusHub: 'jakarta',
        normalSegments: ['iad-to-sjc', 'sjc-to-tyo', 'tyo-to-sgp', 'sgp-to-jkt'],
        failoverSegments: ['iad-to-leo', 'leo-to-sgp', 'sgp-to-jkt'],
        packetKind: 'response',
        baseLatencyMs: 98,
        failoverExtraLatencyMs: 36,
        packetSpeed: 0.68,
      },
    ],
  },
};

export function getJourneySegmentsForStep(
  journeyId: GlobeJourneyId,
  stepIndex: number,
  isFailoverActive: boolean
): GlobeRouteId[] {
  const spec = GLOBE_JOURNEYS[journeyId];
  const step = spec.steps[Math.max(0, Math.min(spec.steps.length - 1, stepIndex))];
  return isFailoverActive ? step.failoverSegments : step.normalSegments;
}

export function computeJourneyAccumulatedLatency(
  journeyId: GlobeJourneyId,
  activeStepIndex: number,
  stepProgress: number,
  isFailoverActive: boolean
): number {
  const spec = GLOBE_JOURNEYS[journeyId];
  let total = 0;
  for (let i = 0; i < spec.steps.length; i++) {
    const step = spec.steps[i];
    const stepMs =
      step.baseLatencyMs + (isFailoverActive ? step.failoverExtraLatencyMs : 0);
    if (i < activeStepIndex) {
      total += stepMs;
    } else if (i === activeStepIndex) {
      total += Math.round(stepMs * Math.max(0.12, Math.min(1, stepProgress)));
    }
  }
  return total;
}
