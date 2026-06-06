from odoo import models, fields


from odoo import models, fields, api
import logging
_logger = logging.getLogger(__name__)

class PosPaymentMethod(models.Model):
    _inherit = 'pos.payment.method'

    use_midtrans = fields.Boolean(string='Enable Midtrans Payment', default=False)

    @api.model
    def _load_pos_data_fields(self, config_id):
        params = super()._load_pos_data_fields(config_id)
        params.append('use_midtrans')
        return params

class PosSession(models.Model):
    _inherit = 'pos.session'

    def _loader_params_pos_payment_method(self):
        params = super()._loader_params_pos_payment_method()
        if 'fields' in params['search_params']:
            params['search_params']['fields'].append('use_midtrans')
        _logger.info("Midtrans: Loading POS Payment Method fields (v18): %s", params.get('search_params', {}).get('fields'))
        return params
