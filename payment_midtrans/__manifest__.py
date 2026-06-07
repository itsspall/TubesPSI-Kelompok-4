{
    'name': 'Payment Provider: Midtrans',
    'version': '19.0.1.0.0',
    'category': 'Accounting/Payment Providers',
    'summary': 'Payment provider for Midtrans QRIS (Indonesia)',
    'depends': ['payment', 'point_of_sale'],
    'external_dependencies': {
        'python': ['midtransclient'],
    },
    'data': [
        'views/payment_provider_views.xml',
        'views/pos_payment_method_views.xml',
        'data/payment_provider_data.xml',
    ],
    'assets': {
        'point_of_sale._assets_pos': [
            'payment_midtrans/static/src/js/pos_midtrans.js',
        ],
    },
    'license': 'LGPL-3',
}
