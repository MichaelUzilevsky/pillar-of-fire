import { registerRootComponent } from 'expo';
import './src/data/session'; // registers the background GPS task before anything else
import App from './App';

registerRootComponent(App);
