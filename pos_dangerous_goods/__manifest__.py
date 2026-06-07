# -*- coding: utf-8 -*-
{
    'name': 'POS Dangerous Goods Warning',
    'version': '1.0',
    'category': 'Sales/Point of Sale',
    'summary': 'Show warning popup when dangerous goods are added to cart',
    'depends': ['point_of_sale'],
    'data': [
        'views/product_views.xml',
    ],
    'assets': {
        'point_of_sale._assets_pos': [
            'pos_dangerous_goods/static/src/app/pos_store.js',
        ],
    },
    'installable': True,
    'license': 'LGPL-3',
}
