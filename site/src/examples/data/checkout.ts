export const checkout = [
  { from: 'Cart', to: 'Checkout', orders: 640 },
  { from: 'Cart', to: 'cart-exit', orders: 560 },
  { from: 'Checkout', to: 'Failed', orders: 40 },
  { from: 'Checkout', to: 'checkout-exit', orders: 80 },
  { from: 'Checkout', to: 'Paid', orders: 520 },
];
