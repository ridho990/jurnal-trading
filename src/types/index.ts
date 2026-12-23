/**
 * File definisi tipe TypeScript (shared types) untuk aplikasi Jurnal Trading.
 *
 * Dengan menaruh seluruh kontrak tipe di satu file, backend (API Routes) dan
 * frontend (komponen React) memiliki struktur data yang konsisten dan aman.
 */

/** Jenis pasar / instrumen trading yang didukung. */
export type TradeMarket = "stock" | "crypto" | "forex" | "commodity";

/** Arah posisi trading (`long` = beli naik, `short` = jual turun). */
export type TradeDirection = "long" | "short";

/**
 * Siklus hidup sebuah rencana trading:
 * - `planned`   : Baru direncanakan (belum entry)
 * - `executed`  : Rencana sudah dieksekusi (posisi sedang berjalan)
 * - `closed`    : Posisi sudah ditutup dan hasilnya sudah dicatat
 * - `cancelled` : Rencana dibatalkan (setup tidak valid / tidak tersentuh)
 */
export type TradeStatus = "planned" | "executed" | "closed" | "cancelled";

/** Hasil akhir dari sebuah posisi trading yang sudah ditutup (`closed`). */
export type TradeOutcome = "win" | "loss" | "breakeven";

/**
 * Representasi baris tabel `users` langsung dari SQLite.
 * Catatan: SQLite tidak punya tipe BOOLEAN asli, jadi kolom `email_verified`
 * disimpan sebagai INTEGER (0 = belum, 1 = sudah).
 */
export interface DbUser {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  email_verified: number;
  email_verified_at: string | null;
  created_at: string;
}

/**
 * Representasi data user yang AMAN dikirim ke frontend.
 * `password_hash` sengaja tidak pernah disertakan di sini!
 */
export interface PublicUser {
  id: number;
  name: string;
  email: string;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  createdAt: string;
}

/**
 * Representasi baris tabel `email_verification_tokens` di SQLite.
 * Token asli tidak pernah disimpan; yang disimpan hanya hash SHA-256-nya.
 */
export interface DbVerificationToken {
  id: number;
  user_id: number;
  token_hash: string;
  expires_at: string;
  used_at: string | null;
  created_at: string;
}

/** Representasi baris tabel `trades` langsung dari SQLite (snake_case). */
export interface DbTrade {
  id: number;
  user_id: number;
  symbol: string;
  market: TradeMarket;
  direction: TradeDirection;
  status: TradeStatus;
  support_level: number | null;
  resistance_level: number | null;
  entry_price: number;
  stop_loss: number;
  take_profit: number;
  risk_amount: number | null;
  position_size: number | null;
  risk_reward_ratio: number;
  setup_notes: string;
  outcome: TradeOutcome | null;
  exit_price: number | null;
  pnl_amount: number | null;
  pnl_percent: number | null;
  review_notes: string;
  planned_at: string;
  executed_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Representasi data rencana & jurnal trading dalam format camelCase
 * yang dikirim ke frontend (React).
 */
export interface TradeItem {
  id: number;
  userId: number;
  symbol: string;
  market: TradeMarket;
  direction: TradeDirection;
  status: TradeStatus;
  supportLevel: number | null;
  resistanceLevel: number | null;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  riskAmount: number | null;
  positionSize: number | null;
  riskRewardRatio: number;
  setupNotes: string;
  outcome: TradeOutcome | null;
  exitPrice: number | null;
  pnlAmount: number | null;
  pnlPercent: number | null;
  reviewNotes: string;
  plannedAt: string;
  executedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Ringkasan performa trading per jenis pasar (`GROUP BY market`). */
export interface MarketBreakdownItem {
  market: TradeMarket;
  totalClosed: number;
  winCount: number;
  lossCount: number;
  totalPnl: number;
}

/** Satu titik data untuk grafik kurva ekuitas (akumulasi PnL dari waktu ke waktu). */
export interface EquityCurvePoint {
  tradeId: number;
  symbol: string;
  closedAt: string;
  pnlAmount: number;
  cumulativePnl: number;
}

/**
 * Rekapan statistik performa keseluruhan dari rencana trading yang dieksekusi & ditutup.
 */
export interface TradeSummary {
  totalPlans: number;
  plannedCount: number;
  executedCount: number;
  closedCount: number;
  cancelledCount: number;
  winCount: number;
  lossCount: number;
  breakevenCount: number;
  /** Persentase kemenangan dari seluruh trade yang sudah ditutup (0-100). */
  winRate: number;
  /** Total profit/loss nominal dari seluruh trade yang sudah ditutup. */
  totalPnl: number;
  /** Rata-rata profit dari trade yang win (null jika belum ada win). */
  avgProfit: number | null;
  /** Rata-rata loss (negatif) dari trade yang loss (null jika belum ada loss). */
  avgLoss: number | null;
  /** Profit terbesar dalam satu trade. */
  bestTrade: number | null;
  /** Loss terdalam dalam satu trade. */
  worstTrade: number | null;
  /** Rata-rata rasio Risk:Reward yang direncanakan. */
  avgPlannedRR: number;
  /** Total profit dibagi total loss absolut (null jika belum ada loss). */
  profitFactor: number | null;
  /** Rekapan hasil berdasarkan jenis pasar (saham/crypto/forex/komoditas). */
  marketBreakdown: MarketBreakdownItem[];
  /** Daftar kumulatif PnL untuk visualisasi perkembangan saldo/ekuitas. */
  equityCurve: EquityCurvePoint[];
}

/**
 * Payload (isi data) yang disimpan di dalam token JWT.
 * Jangan menaruh data sensitif seperti password di dalam JWT karena
 * isi JWT bisa di-decode (dibaca) oleh siapa saja.
 */
export interface JwtPayload {
  sub: string; // subject: ID user dalam bentuk string
  email: string;
  name: string;
}
