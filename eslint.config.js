import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', '.tts-cache/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
