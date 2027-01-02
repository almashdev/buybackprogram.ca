// React Native for a browser: react-native-web with the parts a phone has and a browser does not.
export * from 'rnw';
import * as R from 'rnw';

const os = localStorage.getItem('look:os') || 'ios';
export const Linking = { ...R.Linking, openURL: async () => {}, addEventListener: () => ({ remove() {} }), getInitialURL: async () => null, openSettings: async () => {} };
export const Alert = { alert: (t, m) => { console.log('alert', t, m); } };
export const Platform = { ...R.Platform, OS: os, select: (o) => o[os] ?? o.native ?? o.default };
export const PermissionsAndroid = {};
export const TurboModuleRegistry = { get: () => null, getEnforcing: () => ({}) };
export const requireNativeComponent = () => R.View;
