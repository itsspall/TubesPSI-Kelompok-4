import base64
import logging
import requests

from odoo import http
from odoo.http import request

_logger = logging.getLogger(__name__)

SANDBOX_URL = 'https://api.sandbox.midtrans.com/v2'
PRODUCTION_URL = 'https://api.midtrans.com/v2'

PAYMENT_TYPE_MAP = {
    'qris': ['qris', 'gopay', 'shopeepay'],
    'gopay': ['gopay'],
    'bank_transfer': ['bank_transfer'],
    'shopeepay': ['shopeepay'],
    'credit_card': ['credit_card'],
    'kredivo': ['kredivo'],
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

    @http.route('/pos/midtrans/create_transaction', type='json', auth='user')
    def create_transaction(self, order_id, amount, payment_method_id, payment_type):
        provider = self._get_provider()
        if not provider or not provider.midtrans_server_key:
            return {'error': 'Midtrans belum dikonfigurasi di Payment Provider'}

        import midtransclient

        snap = midtransclient.Snap(
            is_production=provider.midtrans_is_production,
            server_key=provider.midtrans_server_key,
            client_key=provider.midtrans_client_key,
        )

        enabled_payments = PAYMENT_TYPE_MAP.get(payment_type, [payment_type])

        payload = {
            'transaction_details': {
                'order_id': order_id,
                'gross_amount': int(amount),
            },
            'item_details': [{
                'id': order_id,
                'price': int(amount),
                'quantity': 1,
                'name': f'Pembayaran POS {order_id}',
            }],
            'enabled_payments': enabled_payments,
        }

        try:
            transaction = snap.create_transaction(payload)
        except Exception as e:
            _logger.error('Midtrans Snap error: %s', e)
            return {'error': str(e)}

        _logger.info('Midtrans Snap response: %s', transaction)

        return {
            'success': True,
            'order_id': order_id,
            'redirect_url': transaction['redirect_url'],
            'token': transaction.get('token', ''),
        }

    @http.route('/pos/midtrans/check_status', type='json', auth='user')
    def check_status(self, order_id, payment_method_id):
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
