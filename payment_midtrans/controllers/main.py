import base64
import logging
import requests

from odoo import http
from odoo.http import request

_logger = logging.getLogger(__name__)

SANDBOX_URL = 'https://api.sandbox.midtrans.com/v2'
PRODUCTION_URL = 'https://api.midtrans.com/v2'

# Mapping metode pembayaran ke payload Midtrans
PAYMENT_TYPE_MAP = {
    'qris': {'payment_type': 'qris'},
    'gopay': {'payment_type': 'gopay'},
    'shopeepay': {'payment_type': 'shopeepay'},
    'bca_transfer': {'payment_type': 'bank_transfer', 'bank_transfer': {'bank': 'bca'}},
    'bni_transfer': {'payment_type': 'bank_transfer', 'bank_transfer': {'bank': 'bni'}},
    'bri_transfer': {'payment_type': 'bank_transfer', 'bank_transfer': {'bank': 'bri'}},
    'mandiri_transfer': {'payment_type': 'echannel', 'echannel': {'bill_info1': 'Payment:', 'bill_info2': 'Online purchase'}},
    'permata_transfer': {'payment_type': 'permata'},
}


class MidtransController(http.Controller):

    def _get_provider(self):
        return request.env['payment.provider'].sudo().search([
            ('code', '=', 'midtrans')
        ], limit=1)

    def _get_base_url(self, provider):
        return PRODUCTION_URL if provider.midtrans_is_production else SANDBOX_URL

    def _get_auth(self, server_key):
        encoded = base64.b64encode(f'{server_key}:'.encode()).decode()
        return f'Basic {encoded}'

    @http.route('/pos/midtrans/create_charge', type='json', auth='user')
    def create_charge(self, order_id, amount, payment_type):
        provider = self._get_provider()
        if not provider or not provider.midtrans_server_key:
            return {'error': 'Midtrans belum dikonfigurasi di Payment Provider'}

        if payment_type not in PAYMENT_TYPE_MAP:
            return {'error': f'Metode pembayaran "{payment_type}" tidak didukung'}

        base_url = self._get_base_url(provider)
        headers = {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'Authorization': self._get_auth(provider.midtrans_server_key),
        }

        payload = {
            **PAYMENT_TYPE_MAP[payment_type],
            'transaction_details': {
                'order_id': order_id,
                'gross_amount': int(amount),
            },
        }

        _logger.info('Midtrans charge request: %s', payload)

        resp = requests.post(f'{base_url}/charge', json=payload, headers=headers, timeout=30)
        data = resp.json()
        _logger.info('Midtrans charge response: %s', data)

        if data.get('status_code') != '201':
            return {'error': data.get('status_message', 'Gagal membuat transaksi')}

        transaction_id = data.get('transaction_id')
        result = {
            'success': True,
            'transaction_id': transaction_id,
            'order_id': data.get('order_id'),
            'payment_type': payment_type,
        }

        # QRIS: kembalikan URL gambar QR
        if payment_type == 'qris':
            midtrans_qr_url = ''
            for action in data.get('actions', []):
                if action.get('name') == 'generate-qr-code':
                    midtrans_qr_url = action.get('url', '')
                    break
            result['qr_url'] = f'/pos/midtrans/qr_image/{transaction_id}'
            result['midtrans_qr_url'] = midtrans_qr_url

        # GoPay: kembalikan redirect URL / deeplink
        elif payment_type == 'gopay':
            redirect_url = ''
            deeplink_url = ''
            for action in data.get('actions', []):
                if action.get('name') == 'deeplink-redirect':
                    redirect_url = action.get('url', '')
                elif action.get('name') == 'generate-qr-code':
                    deeplink_url = action.get('url', '')
            result['redirect_url'] = redirect_url
            result['qr_url'] = f'/pos/midtrans/qr_image/{transaction_id}' if deeplink_url else ''

        # ShopeePay: kembalikan redirect URL
        elif payment_type == 'shopeepay':
            redirect_url = ''
            for action in data.get('actions', []):
                if action.get('name') == 'deeplink-redirect':
                    redirect_url = action.get('url', '')
                    break
            result['redirect_url'] = redirect_url

        # Bank Transfer / Permata: kembalikan VA number
        elif payment_type in ('bca_transfer', 'bni_transfer', 'bri_transfer', 'permata_transfer'):
            va_numbers = data.get('va_numbers', [])
            if va_numbers:
                result['va_number'] = va_numbers[0].get('va_number', '')
                result['bank'] = va_numbers[0].get('bank', '').upper()
            elif data.get('permata_va_number'):
                result['va_number'] = data.get('permata_va_number', '')
                result['bank'] = 'PERMATA'

        # Mandiri: kembalikan bill key dan company code
        elif payment_type == 'mandiri_transfer':
            result['bill_key'] = data.get('bill_key', '')
            result['company_code'] = data.get('company_code', '')

        return result

    @http.route('/pos/midtrans/qr_image/<string:transaction_id>', type='http', auth='user')
    def qr_image(self, transaction_id):
        provider = self._get_provider()
        if not provider:
            return request.not_found()

        base_url = self._get_base_url(provider)
        headers = {
            'Authorization': self._get_auth(provider.midtrans_server_key),
        }

        resp = requests.get(f'{base_url}/qris/{transaction_id}/qr-code', headers=headers, timeout=30)

        return request.make_response(resp.content, headers=[
            ('Content-Type', 'image/png'),
            ('Cache-Control', 'no-cache'),
        ])

    @http.route('/pos/midtrans/check_status', type='json', auth='user')
    def check_status(self, order_id):
        provider = self._get_provider()
        if not provider or not provider.midtrans_server_key:
            return {'error': 'Midtrans belum dikonfigurasi'}

        base_url = self._get_base_url(provider)
        headers = {
            'Accept': 'application/json',
            'Authorization': self._get_auth(provider.midtrans_server_key),
        }

        resp = requests.get(f'{base_url}/{order_id}/status', headers=headers, timeout=30)
        data = resp.json()

        return {
            'transaction_status': data.get('transaction_status'),
            'order_id': data.get('order_id'),
        }

    @http.route('/pos/midtrans/create_snap_token', type='json', auth='user')
    def create_snap_token(self, order_id, amount, payment_type=None):
        provider = self._get_provider()
        if not provider or not provider.midtrans_server_key:
            return {'error': 'Midtrans belum dikonfigurasi di Payment Provider'}

        import midtransclient
        try:
            snap = midtransclient.Snap(
                is_production=provider.midtrans_is_production,
                server_key=provider.midtrans_server_key,
                client_key=provider.midtrans_client_key
            )

            snap_payment_map = {
                'qris': ['qris', 'gopay', 'shopeepay'],
                'gopay': ['gopay'],
                'bank_transfer': ['bank_transfer'],
                'shopeepay': ['shopeepay'],
                'credit_card': ['credit_card'],
                'kredivo': ['kredivo'],
            }
            enabled_payments = snap_payment_map.get(payment_type, ["qris", "gopay", "bank_transfer", "shopeepay", "credit_card", "kredivo"])

            payload = {
                "transaction_details": {
                    "order_id": order_id,
                    "gross_amount": int(amount),
                },
                "item_details": [{
                    "id": order_id,
                    "price": int(amount),
                    "quantity": 1,
                    "name": f"Pembayaran POS {order_id}",
                }],
                "enabled_payments": enabled_payments
            }

            _logger.info("Midtrans Snap request payload: %s", payload)
            transaction = snap.create_transaction(payload)
            _logger.info("Midtrans Snap response: %s", transaction)

            return {
                'success': True,
                'token': transaction['token'],
                'redirect_url': transaction['redirect_url'],
                'client_key': provider.midtrans_client_key,
                'is_production': provider.midtrans_is_production,
            }
        except Exception as e:
            _logger.error("Gagal membuat Snap token: %s", str(e))
            return {'error': str(e)}
