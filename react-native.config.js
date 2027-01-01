/**
 * Apple purchases and Stripe have no use on Android today. Leaving their native
 * parts out keeps an outdated Google billing library out of the Play bundle.
 */
module.exports = {
  dependencies: {
    'react-native-iap': { platforms: { android: null } },
    '@stripe/stripe-react-native': { platforms: { android: null } },
  },
};
