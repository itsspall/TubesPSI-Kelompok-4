/** @odoo-module **/

import { patch } from "@web/core/utils/patch";
import { PaymentScreen } from "@point_of_sale/app/screens/payment_screen/payment_screen";
import { rpc } from "@web/core/network/rpc";
import { onWillUnmount } from "@odoo/owl";

const MIDTRANS_PAYMENT_TYPES = [
    { value: 'qris', label: 'QRIS', sub: 'OVO, Dana, LinkAja, etc', icon: '/payment_midtrans/static/src/img/qris.png' },
    { value: 'gopay', label: 'GoPay', sub: 'Bayar pakai aplikasi Gojek', icon: '/payment_midtrans/static/src/img/gopay.png' },
    { value: 'bank_transfer', label: 'Bank Transfer / VA', sub: 'BCA, Mandiri, BNI, BRI', icon: '/payment_midtrans/static/src/img/bank-transfer.png' },
    { value: 'shopeepay', label: 'ShopeePay', sub: 'Bayar pakai aplikasi Shopee', icon: '/payment_midtrans/static/src/img/shopeepay.png' },
    { value: 'credit_card', label: 'Credit Card', sub: 'Visa, Mastercard, JCB', icon: '/payment_midtrans/static/src/img/credit-card.png' },
    { value: 'kredivo', label: 'Kredivo', sub: 'Beli sekarang, bayar nanti', icon: '/payment_midtrans/static/src/img/kredivo.png' },
];

patch(PaymentScreen.prototype, {
    setup() {
        super.setup(...arguments);
        this.midtransPolling = null;
        this._injectMidtransStyles();
        onWillUnmount(() => {
            this._closePendingOverlay();
        });
    },

    _injectMidtransStyles() {
        if (document.getElementById('midtrans-styles')) return;
        const style = document.createElement('style');
        style.id = 'midtrans-styles';
        style.innerHTML = `
            .midtrans-overlay {
                position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                background: rgba(0,0,0,0.5); z-index: 9999;
                display: flex; align-items: center; justify-content: center;
                backdrop-filter: blur(4px);
            }
            .midtrans-modal {
                background: #f8f9fa; border-radius: 20px; width: 100%; max-width: 400px;
                box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04);
                overflow: hidden; animation: midtrans-fade-up 0.3s ease-out;
            }
            @keyframes midtrans-fade-up {
                from { opacity: 0; transform: translateY(20px); }
                to { opacity: 1; transform: translateY(0); }
            }
            .midtrans-header {
                padding: 20px; background: white; border-bottom: 1px solid #eee;
                display: flex; align-items: center; justify-content: space-between;
            }
            .midtrans-header h2 { margin: 0; font-size: 1.25rem; font-weight: 700; color: #1a1a1a; }
            .midtrans-close { cursor: pointer; font-size: 20px; color: #666; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; border-radius: 50%; transition: background 0.2s; }
            .midtrans-close:hover { background: #f0f0f0; }
            .midtrans-list { padding: 16px; max-height: 60vh; overflow-y: auto; }
            .midtrans-item {
                background: white; border: 1px solid #eee; border-radius: 12px;
                padding: 16px; margin-bottom: 12px; cursor: pointer;
                display: flex; align-items: center; gap: 16px;
                transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
            }
            .midtrans-item:hover { border-color: #ff9800; transform: scale(1.02); box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
            .midtrans-item-icon { width: 48px; height: 48px; background: white; border-radius: 10px; display: flex; align-items: center; justify-content: center; overflow: hidden; border: 1px solid #f0f0f0; }
            .midtrans-item-icon img { width: 100%; height: 100%; object-fit: contain; padding: 4px; }
            .midtrans-item-info { flex: 1; text-align: left; }
            .midtrans-item-label { display: block; font-weight: 600; font-size: 15px; color: #1a1a1a; }
            .midtrans-item-sub { display: block; font-size: 12px; color: #888; margin-top: 2px; }
            .midtrans-item-arrow { color: #ccc; font-size: 18px; }
            .midtrans-footer { padding: 16px; background: white; border-top: 1px solid #eee; }
            .midtrans-btn-cancel { width: 100%; padding: 12px; border: none; border-radius: 12px; background: #6c757d; color: white; font-weight: 600; cursor: pointer; transition: opacity 0.2s; }
            .midtrans-btn-cancel:hover { opacity: 0.9; }
        `;
        document.head.appendChild(style);
    },

    async addNewPaymentLine(paymentMethod) {
        console.log("[Midtrans POS] addNewPaymentLine called. Method:", paymentMethod.name, "use_midtrans flag:", paymentMethod.use_midtrans);
        if (!paymentMethod.use_midtrans) {
            console.log("[Midtrans POS] Skipped Midtrans flow because use_midtrans is falsy/undefined.");
            return super.addNewPaymentLine(...arguments);
        }
        console.log("[Midtrans POS] Intercepted. Showing payment type selector.");
        this._showMidtransTypeSelector(paymentMethod);
        return true;
    },

    _showMidtransTypeSelector(paymentMethod) {
        const overlay = document.createElement('div');
        overlay.className = 'midtrans-overlay';
        overlay.id = 'midtrans-type-selector';
        overlay.innerHTML = `
            <div class="midtrans-modal">
                <div class="midtrans-header">
                    <span class="midtrans-close" id="midtrans-close-btn">&times;</span>
                    <h2>Pilih Metode</h2>
                    <span style="color: #ff9800; font-weight: 600; font-size: 14px;">Midtrans</span>
                </div>
                <div class="midtrans-list">
                    ${MIDTRANS_PAYMENT_TYPES.map(t => `
                        <div class="midtrans-item" data-type="${t.value}">
                            <div class="midtrans-item-icon">
                                <img src="${t.icon}" alt="${t.label}"/>
                            </div>
                            <div class="midtrans-item-info">
                                <span class="midtrans-item-label">${t.label}</span>
                                <span class="midtrans-item-sub">${t.sub}</span>
                            </div>
                            <div class="midtrans-item-arrow">&rsaquo;</div>
                        </div>
                    `).join('')}
                </div>
                <div class="midtrans-footer">
                    <button class="midtrans-btn-cancel" id="midtrans-type-cancel">Batal</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);

        overlay.querySelectorAll('.midtrans-item').forEach(btn => {
            btn.addEventListener('click', () => {
                const paymentType = btn.dataset.type;
                overlay.remove();
                this._midtransPayment(paymentMethod, paymentType);
            });
        });

        const closeBtn = () => overlay.remove();
        document.getElementById('midtrans-type-cancel').addEventListener('click', closeBtn);
        document.getElementById('midtrans-close-btn').addEventListener('click', closeBtn);
    },

    async _loadSnapScript(isProduction, clientKey) {
        if (window.snap) {
            return Promise.resolve();
        }
        return new Promise((resolve) => {
            const scriptId = "midtrans-snap-js";
            let script = document.getElementById(scriptId);
            if (script) {
                const checkInterval = setInterval(() => {
                    if (window.snap) {
                        clearInterval(checkInterval);
                        resolve();
                    }
                }, 100);
                return;
            }
            script = document.createElement("script");
            script.id = scriptId;
            script.src = isProduction
                ? "https://app.midtrans.com/snap/snap.js"
                : "https://app.sandbox.midtrans.com/snap/snap.js";
            if (clientKey) {
                script.setAttribute("data-client-key", clientKey);
            }
            script.onload = () => {
                console.log("[Midtrans POS] snap.js loaded successfully.");
                resolve();
            };
            script.onerror = (e) => {
                console.error("[Midtrans POS] Failed to load snap.js:", e);
                resolve();
            };
            document.head.appendChild(script);
        });
    },

    async _midtransPayment(paymentMethod, paymentType) {
        const order = this.currentOrder;
        const amount = order.remainingDue;
        console.log("[Midtrans POS] Initiating Snap transaction. Total amount:", amount);

        if (amount <= 0) {
            console.warn("[Midtrans POS] Aborted: amount is less than or equal to 0.");
            return;
        }

        const shortUuid = (order.uuid || 'manual').slice(0, 8);
        const orderId = `POS-${shortUuid}-${Date.now()}`;
        console.log("[Midtrans POS] Order generated ID:", orderId);

        let result;
        try {
            console.log("[Midtrans POS] Sending RPC request /pos/midtrans/create_snap_token...");
            result = await rpc('/pos/midtrans/create_snap_token', {
                order_id: orderId,
                amount: amount,
                payment_type: paymentType
            });
            console.log("[Midtrans POS] RPC response received:", result);
        } catch (e) {
            console.error("[Midtrans POS] RPC create_snap_token exception:", e);
            alert("Gagal membuat transaksi Midtrans: " + (e.message || e));
            return;
        }

        if (result && result.error) {
            console.error("[Midtrans POS] RPC returned application error:", result.error);
            alert("Midtrans Error: " + result.error);
            return;
        }

        if (result && result.token) {
            console.log("[Midtrans POS] Snap token successfully fetched. Loading snap.js...");
            await this._loadSnapScript(result.is_production, result.client_key);
            if (!window.snap) {
                alert("Gagal memuat library Midtrans Snap. Periksa koneksi internet Anda.");
                return;
            }

            console.log("[Midtrans POS] Triggering window.snap.pay for token:", result.token);
            window.snap.pay(result.token, {
                onSuccess: (snapResult) => {
                    console.log("[Midtrans POS] Snap payment success:", snapResult);
                    this._completeMidtransPayment(paymentMethod, amount);
                },
                onPending: (snapResult) => {
                    console.log("[Midtrans POS] Snap payment pending:", snapResult);
                    this._showMidtransPendingOverlay(orderId, amount, paymentMethod);
                },
                onError: (snapResult) => {
                    console.error("[Midtrans POS] Snap payment error:", snapResult);
                    alert("Pembayaran gagal: " + (snapResult.status_message || ""));
                },
                onClose: () => {
                    console.log("[Midtrans POS] Snap window closed by user.");
                    this._showMidtransPendingOverlay(orderId, amount, paymentMethod);
                }
            });
        } else {
            console.warn("[Midtrans POS] RPC response does not contain 'token'. Result was:", result);
        }
    },

    _showMidtransPendingOverlay(orderId, amount, paymentMethod) {
        if (document.getElementById('midtrans-pending-overlay')) {
            return;
        }

        const overlay = document.createElement('div');
        overlay.className = 'midtrans-overlay';
        overlay.id = 'midtrans-pending-overlay';
        overlay.innerHTML = `
            <div class="midtrans-modal" style="text-align: center; padding: 32px;">
                <div style="font-size: 64px; margin-bottom: 16px;">⏳</div>
                <h2 style="margin-bottom: 8px;">Menunggu Pembayaran</h2>
                <p style="color: #666; margin-bottom: 24px;">Total Tagihan: <br><b style="font-size: 24px; color: #1a1a1a;">Rp ${parseInt(amount).toLocaleString('id-ID')}</b></p>
                <div style="background: #fff8f0; border: 1px solid #ffe0b2; padding: 16px; border-radius: 12px; margin-bottom: 24px;">
                    <p style="margin: 0; font-size: 14px; color: #e65100;">Selesaikan pembayaran pada jendela yang terbuka atau aplikasi Anda.</p>
                </div>
                <div style="display:flex;justify-content:center;gap:12px;">
                    <button id="midtrans-pending-confirm-btn" style="padding:12px 24px;background:#28a745;color:white;border:none;border-radius:12px;cursor:pointer;font-size:16px;font-weight:600;flex:1;">Konfirmasi Manual</button>
                    <button id="midtrans-pending-cancel-btn" class="midtrans-btn-cancel" style="background:#ff5252;flex:1;">Batal</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);

        document.getElementById('midtrans-pending-confirm-btn').addEventListener('click', () => {
            console.log("[Midtrans POS] Manual confirmation clicked.");
            this._completeMidtransPayment(paymentMethod, amount);
        });

        document.getElementById('midtrans-pending-cancel-btn').addEventListener('click', () => {
            console.log("[Midtrans POS] Cancel clicked on pending overlay.");
            this._closePendingOverlay();
        });

        console.log("[Midtrans POS] Starting status polling every 3 seconds for order:", orderId);
        this.midtransPolling = setInterval(async () => {
            try {
                console.log("[Midtrans POS] Polling order status:", orderId);
                const status = await rpc('/pos/midtrans/check_status', {
                    order_id: orderId,
                });
                console.log("[Midtrans POS] Polling response:", status);

                if (status && (status.transaction_status === 'settlement' || status.transaction_status === 'capture')) {
                    console.log("[Midtrans POS] Payment settlement detected via polling!");
                    this._completeMidtransPayment(paymentMethod, amount);
                } else if (status && ['expire', 'cancel', 'deny'].includes(status.transaction_status)) {
                    console.warn("[Midtrans POS] Payment status indicates failure/cancellation:", status.transaction_status);
                    alert("Pembayaran dibatalkan atau kedaluwarsa.");
                    this._closePendingOverlay();
                }
            } catch (e) {
                console.error("[Midtrans POS] Polling status error:", e);
            }
        }, 3000);
    },

    _completeMidtransPayment(paymentMethod, amount) {
        this._closePendingOverlay();
        const paymentResult = this.currentOrder.addPaymentline(paymentMethod);
        if (paymentResult && paymentResult.status) {
            const line = paymentResult.data;
            line.setAmount(amount);
            console.log("[Midtrans POS] Payment line completed with amount:", amount);
        } else if (!paymentResult || !paymentResult.status) {
            // Odoo 19 fallback direct addition
            const line = this.currentOrder.get_paymentlines().slice(-1)[0];
            if (line) {
                line.setAmount(amount);
            }
        }
        this.numberBuffer.reset();
    },

    _closePendingOverlay() {
        if (this.midtransPolling) {
            console.log("[Midtrans POS] Clearing polling interval.");
            clearInterval(this.midtransPolling);
            this.midtransPolling = null;
        }
        const overlay = document.getElementById('midtrans-pending-overlay');
        if (overlay) {
            console.log("[Midtrans POS] Removing pending overlay from DOM.");
            overlay.remove();
        }
    },
});
