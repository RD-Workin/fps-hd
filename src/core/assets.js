// Every file asked for by a three loader goes through here: phones get the light copies (core/device.js).
import { DefaultLoadingManager } from 'three';
import { assetUrl } from './device.js';
DefaultLoadingManager.setURLModifier(assetUrl);
