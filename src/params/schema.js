// The single list of device parameters the new UI knows about.
// Each entry:
//   key      name in /getparamatersasjson
//   write    name for /setparam (or /setpreset when via = 'preset')
//   type     'range' | 'select' | 'bool'
//   min/max/step, options (for select)
//   page     'light' | 'tv' | 'camera' | 'hue' | 'govee' | 'device'
//   section  group on the page
//   level    'easy' | 'advanced'
//   when     optional (caps) => bool, device condition
//   minKey/maxKey  optional: parameters that hold the range of this device
//            (see resolveParam); min/max are then the fallback
//   def      firmware default (used by reset)
// Ranges follow the firmware's /setparam checks (ambiwebserver_api.cpp) and
// the legacy UI sliders. Labels live in the language files under `param.<key>`.
//
// This list covers the Light and TV pages. The Device page follows later.

export const PRESET_CUSTOM = 999

// Camera presets (legacy UI order). Easy shows the adaptive TV modes only.
export const CAM_WB_PRESETS = [1, 2, 3, 4, 5, 6]
export const CAM_EXPOSURE_PRESETS_EASY = [2, 1, 7, 8]
export const CAM_EXPOSURE_PRESETS = [2, 1, 7, 8, 6, 3, 4, 5]
export const CAM_INNER_PRESETS = [1, 2, 3, 4, 5]
export const CAM_AUTO_OFF_DELAYS = [5, 10, 15, 20, 30, 60, 120]

export const COLOR_PRESETS = [1, 2, 3, 4]
export const BRIGHTNESS_PRESETS = [1, 2, 3, 4, 5, 6]
export const MOTION_PRESETS = [1, 2, 3, 4, 5]

// Device conditions. A phone (app "AmbiBack Cam") answers the same API but has
// none of the firmware's tuning: `fw` marks what only the firmware has.
const fw = (c) => !c.phone
const fwCam = (c) => c.camera && !c.phone
const phone = (c) => Boolean(c.phone)
// Firmware cameras and phones (a phone reports it from app 0.9 on)
const anyCam = (c) => Boolean(c.camera || c.phone)

export const PARAMS = [
  // Brightness
  { key: 'brightness', write: 'setbrightness', preset: 'brightnesspreset', type: 'range', min: 5, max: 255, step: 5, page: 'light', section: 'brightness', level: 'easy', def: 255 },
  { key: 'brightnesspreset', write: 'setbrightnesspreset', via: 'preset', type: 'select', options: [...BRIGHTNESS_PRESETS, PRESET_CUSTOM], page: 'light', section: 'brightness', level: 'easy', when: fw, def: 3 },
  { key: 'colorvaluegain', write: 'setcolorvaluegain', preset: 'brightnesspreset', type: 'range', min: 25, max: 500, step: 5, page: 'light', section: 'brightness', level: 'easy', when: fw, def: 100, boost: { from: 100, strong: 300 } },
  { key: 'minimumluminosity', write: 'setminimumluminosity', type: 'range', min: 0, max: 255, step: 5, page: 'light', section: 'brightness', level: 'advanced', when: fw, def: 0 },

  // Ambient
  { key: 'ambientpreset', write: 'setambientpreset', type: 'select', options: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], page: 'light', section: 'ambient', level: 'easy', when: (c) => c.scenes, def: 0 },
  { key: 'ambientspeed', write: 'setambientspeed', type: 'range', min: 1, max: 10, step: 1, page: 'light', section: 'ambient', level: 'easy', when: (c) => c.scenes, def: 5 },
  { key: 'ambientintensity', write: 'setambientintensity', type: 'range', min: 1, max: 100, step: 1, page: 'light', section: 'ambient', level: 'easy', when: (c) => c.scenes, def: 80 },
  { key: 'ambienthealthintensity', write: 'setambienthealthintensity', type: 'range', min: 1, max: 100, step: 1, page: 'light', section: 'ambient', level: 'easy', when: (c) => c.scenes, def: 80 },

  // Colours
  { key: 'colorpreset', write: 'setcolorpreset', via: 'preset', type: 'select', options: [...COLOR_PRESETS, PRESET_CUSTOM], page: 'light', section: 'colors', level: 'easy', when: fw, def: 1 },
  { key: 'colorboost', write: 'setcolorboost', preset: 'colorpreset', type: 'range', min: 0, max: 100, step: 5, page: 'light', section: 'colors', level: 'advanced', when: fw, def: 0 },
  { key: 'colorboostbalance', write: 'setcolorboostbalance', type: 'range', min: 0, max: 100, step: 5, page: 'light', section: 'colors', level: 'advanced', when: fw, def: 50 },
  { key: 'colorboostmin', write: 'setcolorboostmin', preset: 'colorpreset', type: 'range', min: 0, max: 100, step: 5, page: 'light', section: 'colors', level: 'advanced', when: fw, def: 0 },
  { key: 'colorboostthreshold', write: 'setcolorboostthreshold', preset: 'colorpreset', type: 'range', min: 0, max: 255, step: 1, page: 'light', section: 'colors', level: 'advanced', when: fw, def: 0 },
  { key: 'colorboostred', write: 'setcolorboostred', type: 'range', min: 5, max: 100, step: 5, page: 'light', section: 'colors', level: 'advanced', when: fw, def: 100 },
  { key: 'colorboostgreen', write: 'setcolorboostgreen', type: 'range', min: 5, max: 100, step: 5, page: 'light', section: 'colors', level: 'advanced', when: fw, def: 100 },
  { key: 'colorboostblue', write: 'setcolorboostblue', type: 'range', min: 5, max: 100, step: 5, page: 'light', section: 'colors', level: 'advanced', when: fw, def: 100 },

  // Motion
  { key: 'motionpreset', write: 'setmotionpreset', via: 'preset', type: 'select', options: [...MOTION_PRESETS, PRESET_CUSTOM], page: 'light', section: 'motion', level: 'easy', when: fw, def: 2 },
  { key: 'framesmoothing', write: 'setframesmoothing', preset: 'motionpreset', type: 'range', min: 0, max: 8, step: 1, page: 'light', section: 'motion', level: 'advanced', when: fw, def: 0 },
  { key: 'framelength', write: 'setframelength', preset: 'motionpreset', type: 'range', min: 10, max: 100, step: 5, page: 'light', section: 'motion', level: 'advanced', when: fw, def: 10 },
  // The firmware also requires framedelay >= framelength.
  { key: 'framedelay', write: 'setframedelay', preset: 'motionpreset', type: 'range', min: 10, max: 500, step: 5, page: 'light', section: 'motion', level: 'advanced', when: fw, def: 40 },
  { key: 'fadesmooth', write: 'setfadesmooth', type: 'bool', page: 'light', section: 'motion', level: 'advanced', when: fw, def: 0 },

  // Device
  { key: 'devicename', write: 'setdevicename', type: 'text', page: 'device', section: 'general', level: 'easy', def: 'AmbiBack' },

  // TV: LED layout
  { key: 'horizontal', write: 'sethorizontal', type: 'range', min: 8, max: 120, step: 1, page: 'tv', section: 'leds', level: 'easy', when: (c) => c.ownLeds, def: 32 },
  { key: 'vertical', write: 'setvertical', type: 'range', min: 8, max: 60, step: 1, page: 'tv', section: 'leds', level: 'easy', when: (c) => c.ownLeds, def: 18 },
  { key: 'direction', write: 'setdirection', type: 'select', options: [1, 2, 3, 4, 5, 6, 7, 8], page: 'tv', section: 'leds', level: 'easy', when: (c) => c.ownLeds, def: 1 },
  { key: 'sidetop', write: 'setsidetop', type: 'bool', page: 'tv', section: 'leds', level: 'easy', when: (c) => c.ownLeds, def: 1 },
  { key: 'sideright', write: 'setsideright', type: 'bool', page: 'tv', section: 'leds', level: 'easy', when: (c) => c.ownLeds, def: 1 },
  { key: 'sidebottom', write: 'setsidebottom', type: 'bool', page: 'tv', section: 'leds', level: 'easy', when: (c) => c.ownLeds, def: 1 },
  { key: 'sideleft', write: 'setsideleft', type: 'bool', page: 'tv', section: 'leds', level: 'easy', when: (c) => c.ownLeds, def: 1 },
  { key: 'sidetopbrightness', write: 'settopbrightness', type: 'range', min: 0, max: 100, step: 1, page: 'tv', section: 'leds', level: 'advanced', when: (c) => c.ownLeds, def: 100 },
  { key: 'siderightbrightness', write: 'setrightbrightness', type: 'range', min: 0, max: 100, step: 1, page: 'tv', section: 'leds', level: 'advanced', when: (c) => c.ownLeds, def: 100 },
  { key: 'sidebottombrightness', write: 'setbottombrightness', type: 'range', min: 0, max: 100, step: 1, page: 'tv', section: 'leds', level: 'advanced', when: (c) => c.ownLeds, def: 100 },
  { key: 'sideleftbrightness', write: 'setleftbrightness', type: 'range', min: 0, max: 100, step: 1, page: 'tv', section: 'leds', level: 'advanced', when: (c) => c.ownLeds, def: 100 },
  // LED colour correction (the strip's white point)
  { key: 'colorred', write: 'setcolorred', type: 'range', min: 1, max: 255, step: 1, page: 'tv', section: 'leds', level: 'advanced', when: (c) => c.ownLeds, def: 255 },
  { key: 'colorgreen', write: 'setcolorgreen', type: 'range', min: 1, max: 255, step: 1, page: 'tv', section: 'leds', level: 'advanced', when: (c) => c.ownLeds, def: 255 },
  { key: 'colorblue', write: 'setcolorblue', type: 'range', min: 1, max: 255, step: 1, page: 'tv', section: 'leds', level: 'advanced', when: (c) => c.ownLeds, def: 255 },

  // Camera: picture
  { key: 'camhmirror', write: 'setcamhmirror', type: 'bool', page: 'camera', section: 'camera', level: 'easy', when: fwCam, def: 0 },
  { key: 'camvflip', write: 'setcamvflip', type: 'bool', page: 'camera', section: 'camera', level: 'easy', when: fwCam, def: 0 },
  { key: 'campreset', write: 'setcampreset', via: 'preset', type: 'select', options: [...CAM_WB_PRESETS, PRESET_CUSTOM], page: 'camera', section: 'camera', level: 'easy', when: fwCam, def: 3 },
  { key: 'camexposurepreset', write: 'setcamexposurepreset', via: 'preset', type: 'select', options: [...CAM_EXPOSURE_PRESETS, PRESET_CUSTOM], page: 'camera', section: 'camera', level: 'easy', when: fwCam, def: 2 },
  { key: 'caminnerpreset', write: 'setcaminnerpreset', via: 'preset', type: 'select', options: [...CAM_INNER_PRESETS, PRESET_CUSTOM], page: 'camera', section: 'camera', level: 'easy', when: anyCam, def: 3, phonePage: 'light' },
  { key: 'camautoonoff', write: 'setcamautoonoff', type: 'bool', page: 'camera', section: 'camera', level: 'easy', when: (c) => c.camera, def: 0 },
  { key: 'camautoonoffdelay', write: 'setcamautoonoffdelay', type: 'select', options: CAM_AUTO_OFF_DELAYS, unit: 's', page: 'camera', section: 'camera', level: 'advanced', when: fwCam, def: 15 },


  // Camera in detail (Advanced). Sections follow the legacy UI; ranges are
  // the legacy sliders. Exposure and colour values are stored per preset by
  // the firmware, so changing them does not switch the preset.
  // Picture area
  { key: 'cammode', write: 'setcammode', type: 'select', options: [0, 1, 2], page: 'camera', section: 'cam-area', level: 'advanced', when: fwCam, def: 2 },
  { key: 'camdetaillevel', write: 'setcamdetaillevel', type: 'range', min: 3, max: 15, step: 2, page: 'camera', section: 'cam-area', level: 'advanced', when: (c) => c.camera, def: 7 },
  { key: 'camdetailsmooth', write: 'setcamdetailsmooth', type: 'bool', page: 'camera', section: 'cam-area', level: 'advanced', when: fwCam, def: 1, writeOnly: true },
  { key: 'caminnerhori', write: 'setcaminnerhori', type: 'range', min: 1, max: 50, step: 1, page: 'camera', section: 'cam-area', level: 'advanced', when: fwCam, def: 15, scale: 100, preset: 'caminnerpreset' },
  { key: 'caminnervert', write: 'setcaminnervert', type: 'range', min: 1, max: 50, step: 1, page: 'camera', section: 'cam-area', level: 'advanced', when: fwCam, def: 15, scale: 100, preset: 'caminnerpreset' },
  // Smoothing between camera frames
  { key: 'camsmoothmode', write: 'setcamsmooth', type: 'select', options: [0, 1, 2, 3, 255], page: 'camera', section: 'cam-smooth', level: 'advanced', when: fwCam, def: 0 },
  { key: 'camsmoothenable', write: 'setcamsmoothenable', type: 'bool', page: 'camera', section: 'cam-smooth', level: 'advanced', when: fwCam, def: 0 },
  { key: 'camsmoothmaxframes', write: 'setcamsmoothmaxframes', type: 'range', min: 1, max: 8, step: 1, page: 'camera', section: 'cam-smooth', level: 'advanced', when: fwCam, def: 4 },
  { key: 'camsmoothmaxdiff', write: 'setcamsmoothmaxdiff', type: 'range', min: 8, max: 240, step: 8, page: 'camera', section: 'cam-smooth', level: 'advanced', when: fwCam, def: 128 },
  // White balance and colour
  { key: 'camawhitebalance', write: 'setcamawhitebalance', type: 'bool', page: 'camera', section: 'cam-color', level: 'advanced', when: fwCam, def: 1 },
  { key: 'camawbgaincontrol', write: 'setcamawbgain', type: 'bool', page: 'camera', section: 'cam-color', level: 'advanced', when: fwCam, def: 1 },
  { key: 'camwbmode', write: 'setcamwbmode', type: 'select', options: [0, 1, 2, 3, 4], page: 'camera', section: 'cam-color', level: 'advanced', when: fwCam, def: 0 },
  { key: 'camcolorcorred', write: 'setcamcolorred', type: 'range', min: 5, max: 200, step: 5, page: 'camera', section: 'cam-color', level: 'advanced', when: fwCam, def: 100 },
  { key: 'camcolorcorgreen', write: 'setcamcolorgreen', type: 'range', min: 5, max: 200, step: 5, page: 'camera', section: 'cam-color', level: 'advanced', when: fwCam, def: 100 },
  { key: 'camcolorcorblue', write: 'setcamcolorblue', type: 'range', min: 5, max: 200, step: 5, page: 'camera', section: 'cam-color', level: 'advanced', when: fwCam, def: 100 },
  { key: 'camsaturation', write: 'setcamsaturation', type: 'range', min: -2, max: 2, step: 1, page: 'camera', section: 'cam-color', level: 'advanced', when: fwCam, def: 0 },
  // Adaptive exposure and gain
  { key: 'camadptexp', write: 'setcamadptexp', type: 'bool', page: 'camera', section: 'cam-exposure', level: 'advanced', when: fwCam, def: 1 },
  { key: 'camwhiteactthreshold', write: 'setcamwhiteactthreshold', type: 'range', min: 64, max: 255, step: 1, page: 'camera', section: 'cam-exposure', level: 'advanced', when: fwCam, def: 200 },
  { key: 'camwhiteminamount', write: 'setcamwhiteminimumamount', type: 'range', min: 0, max: 100, step: 1, page: 'camera', section: 'cam-exposure', level: 'advanced', when: fwCam, def: 10 },
  { key: 'camaecminvalue', write: 'setcamaecminvalue', type: 'range', min: 0, max: 600, step: 8, page: 'camera', section: 'cam-exposure', level: 'advanced', when: fwCam, def: 0 },
  { key: 'camaecmaxvalue', write: 'setcamaecmaxvalue', type: 'range', min: 0, max: 1200, step: 8, page: 'camera', section: 'cam-exposure', level: 'advanced', when: fwCam, def: 1200 },
  { key: 'camaecvalue', write: 'setcamaecvalue', type: 'range', min: 0, max: 1200, step: 8, page: 'camera', section: 'cam-exposure', level: 'advanced', when: fwCam, def: 300 },
  { key: 'camadaptivechangepercent', write: 'setcamadaptivechangepercent', type: 'range', min: 1, max: 50, step: 1, page: 'camera', section: 'cam-exposure', level: 'advanced', when: fwCam, def: 10 },
  { key: 'camwhitebeforeactthreshold', write: 'setcambeforewhiteactthreshold', type: 'range', min: 0, max: 64, step: 4, page: 'camera', section: 'cam-exposure', level: 'advanced', when: fwCam, def: 16 },
  { key: 'camadaptivechangedelay', write: 'setcamadaptivechangedelay', type: 'range', min: 0, max: 1000, step: 10, page: 'camera', section: 'cam-exposure', level: 'advanced', when: fwCam, def: 100 },
  { key: 'camadptgain', write: 'setcamadptgain', type: 'bool', page: 'camera', section: 'cam-exposure', level: 'advanced', when: fwCam, def: 0 },
  { key: 'camadptgainmax', write: 'setcamadaptivegainmax', type: 'range', min: 0, max: 16, step: 1, page: 'camera', section: 'cam-exposure', level: 'advanced', when: fwCam, def: 8 },
  { key: 'camadptgaindown', write: 'setcamadaptivegaindown', type: 'range', min: 0, max: 255, step: 1, page: 'camera', section: 'cam-exposure', level: 'advanced', when: fwCam, def: 32 },
  { key: 'camadptgainup', write: 'setcamadaptivegainup', type: 'range', min: 0, max: 255, step: 1, page: 'camera', section: 'cam-exposure', level: 'advanced', when: fwCam, def: 64 },
  { key: 'camagcgain', write: 'setcamagcgain', type: 'range', min: 0, max: 30, step: 1, page: 'camera', section: 'cam-exposure', level: 'advanced', when: fwCam, def: 0, source: 'status' },
  // Black screen detection
  { key: 'camcoloractivationthreshold', write: 'setcamactivationthreshold', type: 'range', min: 0, max: 128, step: 1, page: 'camera', section: 'cam-black', level: 'advanced', when: fwCam, def: 16 },
  { key: 'camminpixelamount', write: 'setcamminpixelamount', type: 'range', min: 0, max: 100, step: 5, page: 'camera', section: 'cam-black', level: 'advanced', when: fwCam, def: 5 },
  { key: 'camcolorblackthresholdsmoothing', write: 'setcamblackthresholdsmooth', type: 'range', min: 0, max: 16, step: 1, page: 'camera', section: 'cam-black', level: 'advanced', when: fwCam, def: 4 },
  { key: 'camcolorblackremovethreshold', write: 'setcamblackremovethreshold', type: 'range', min: 0, max: 128, step: 1, page: 'camera', section: 'cam-black', level: 'advanced', when: fwCam, def: 16 },
  // Legacy "DEVELOPER Camera Options (DO NOT TOUCH)"
  { key: 'camhighquality', write: 'setcamhighquality', type: 'bool', page: 'camera', section: 'cam-developer', level: 'advanced', when: fwCam, def: 0 },
  { key: 'cambpc', write: 'setcambpc', type: 'bool', page: 'camera', section: 'cam-developer', level: 'advanced', when: fwCam, def: 0 },
  { key: 'camwpc', write: 'setcamwpc', type: 'bool', page: 'camera', section: 'cam-developer', level: 'advanced', when: fwCam, def: 1 },
  { key: 'camdenoise', write: 'setcamdenoise', type: 'bool', page: 'camera', section: 'cam-developer', level: 'advanced', when: fwCam, def: 0 },
  { key: 'camlenc', write: 'setcamlenc', type: 'bool', page: 'camera', section: 'cam-developer', level: 'advanced', when: fwCam, def: 1 },
  { key: 'camrawgma', write: 'setcamrawgma', type: 'bool', page: 'camera', section: 'cam-developer', level: 'advanced', when: fwCam, def: 1 },
  { key: 'camcontrast', write: 'setcamcontrast', type: 'range', min: -2, max: 2, step: 1, page: 'camera', section: 'cam-developer', level: 'advanced', when: fwCam, def: 0 },
  { key: 'cambrightness', write: 'setcambrightness', type: 'range', min: -2, max: 2, step: 1, page: 'camera', section: 'cam-developer', level: 'advanced', when: fwCam, def: 0 },
  { key: 'camaec', write: 'setcamaec', type: 'bool', page: 'camera', section: 'cam-developer', level: 'advanced', when: fwCam, def: 1 },
  { key: 'camaec2', write: 'setcamaec2', type: 'bool', page: 'camera', section: 'cam-developer', level: 'advanced', when: fwCam, def: 0 },
  { key: 'camaelevels', write: 'setcamaelevels', type: 'range', min: -2, max: 2, step: 1, page: 'camera', section: 'cam-developer', level: 'advanced', when: fwCam, def: 0 },
  { key: 'camagaincontrol', write: 'setcamagaincontrol', type: 'bool', page: 'camera', section: 'cam-developer', level: 'advanced', when: fwCam, def: 1, writeOnly: true },
  // Legacy "EXPERT Options (DO NOT TOUCH)". Resolution 1 (128x160) fails in camera mode and is not offered.
  { key: 'camperformance', write: 'setcamperformance', type: 'select', options: [0, 1, 2, 3, 4, 5, 6], labels: ['50 fps', '45 fps', '40 fps', '35 fps', '30 fps', '25 fps', '20 fps'], page: 'camera', section: 'cam-expert', level: 'advanced', when: fwCam, def: 5 },
  { key: 'camresolution', write: 'setcamres', type: 'select', options: [0, 2, 3, 4, 5], labels: { 0: '160×120', 1: '128×160', 2: '176×144', 3: '240×176', 4: '320×240', 5: '400×296' }, page: 'camera', section: 'cam-expert', level: 'advanced', when: fwCam, def: 4 },
  { key: 'camquality', write: 'setcamquality', type: 'range', min: 0, max: 63, step: 1, page: 'camera', section: 'cam-expert', level: 'advanced', when: fwCam, def: 40 },
  { key: 'camflicker', write: 'setcamflicker', type: 'select', options: [0, 1, 2], page: 'camera', section: 'cam-expert', level: 'advanced', when: fwCam, def: 0 },
  { key: 'camfreq', write: 'setcamfreq', type: 'select', options: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], labels: ['10 MHz', '12 MHz', '14 MHz', '16 MHz', '18 MHz', '20 MHz', '22 MHz', '24 MHz', '25 MHz', '26 MHz', '27 MHz'], page: 'camera', section: 'cam-expert', level: 'advanced', when: fwCam, def: 10 },
  { key: 'camfbcount', write: 'setcambufcount', type: 'select', options: [1, 2, 3, 4, 5], labels: { 1: '1', 2: '2', 3: '3', 4: '4', 5: '5' }, page: 'camera', section: 'cam-expert', level: 'advanced', when: fwCam, def: 2 },
  { key: 'camdcw', write: 'setcamdcw', type: 'bool', page: 'camera', section: 'cam-expert', level: 'advanced', when: fwCam, def: 1 },
  { key: 'camoverclock', write: 'setcamoverclock', type: 'bool', page: 'camera', section: 'cam-expert', level: 'advanced', when: fwCam, def: 0 },
  { key: 'camspecialeffect', write: 'setcamspecialeffect', type: 'select', options: [0, 1, 2, 3, 4, 5, 6], page: 'camera', section: 'cam-expert', level: 'advanced', when: fwCam, def: 0 },
  { key: 'camcolorbar', write: 'setcamcolorbar', type: 'bool', page: 'camera', section: 'cam-expert', level: 'advanced', when: fwCam, def: 0, writeOnly: true },
  { key: 'camagainceilingsensor', write: 'setcamagainceilingsensor', type: 'select', options: [0, 1, 2, 3, 4, 5, 6], labels: ['x2', 'x4', 'x8', 'x16', 'x32', 'x64', 'x128'], page: 'camera', section: 'cam-expert', level: 'advanced', when: fwCam, def: 0, writeOnly: true },


  // Device page (Advanced unless noted). Protected values need the device key on claimed devices.
  { key: 'restorelastledmode', write: 'setrestorelastledmode', type: 'bool', page: 'device', section: 'general', level: 'advanced', when: fw, def: 0 },
  { key: 'buttonmode', write: 'setbuttonmode', type: 'select', options: [0, 1, 2, 3, 4, 5, 6], page: 'device', section: 'general', level: 'advanced', when: fw, def: 0 },
  { key: 'wififailhandling', write: 'setwififail', type: 'select', options: [0, 1, 2], page: 'device', section: 'general', level: 'advanced', protected: true, when: fw, def: 0 },
  // WiFi radio options for weak links (firmware 0.5.243). Set at start: a change needs a restart.
  { key: 'wifino11b', write: 'setwifino11b', type: 'bool', page: 'device', section: 'wifi', level: 'advanced', protected: true, when: fw, def: 0 },
  { key: 'wifino11n', write: 'setwifino11n', type: 'bool', page: 'device', section: 'wifi', level: 'advanced', protected: true, when: fw, def: 0 },
  { key: 'deviceapenabled', write: 'setwifiapenable', type: 'bool', page: 'device', section: 'ap', level: 'advanced', protected: true, when: fw, def: 0 },
  { key: 'provisioningenabled', write: 'setprovisioningenable', type: 'bool', page: 'device', section: 'ap', level: 'advanced', protected: true, when: fw, def: 1 },
  { key: 'provisioningtimeoutminutes', write: 'setprovisioningtimeout', type: 'range', min: 1, max: 60, step: 1, page: 'device', section: 'ap', level: 'advanced', protected: true, when: fw, def: 5 },
  { key: 'ambibackrelaydirect', write: 'setrelaytodirect', type: 'bool', page: 'device', section: 'relay', level: 'advanced', when: (c) => c.relay, protected: true, def: 0 },
  { key: 'ambibackrelaywifidirect', write: 'setrelaywifidirect', type: 'bool', page: 'device', section: 'relay', level: 'advanced', when: (c) => c.relay, protected: true, def: 0 },
  { key: 'ambibackrelaymode', write: 'setrelaymode', type: 'select', options: [1, 2], labels: { 1: 'UDP', 2: 'TCP' }, page: 'device', section: 'relay', level: 'advanced', when: (c) => c.relay, protected: true, def: 1 },
  // Relay pacing (firmware 0.5.243): fewer frames while the ping to the receiver is slow
  { key: 'relaypace', write: 'setrelaypace', type: 'bool', page: 'device', section: 'relay', level: 'advanced', when: (c) => c.relay, protected: true, def: 1 },
  { key: 'relaypacebadms', write: 'setrelaypacebadms', type: 'range', min: 60, max: 1000, step: 10, page: 'device', section: 'relay', level: 'advanced', when: (c) => c.relay, protected: true, def: 120 },
  { key: 'relaypacegoodms', write: 'setrelaypacegoodms', type: 'range', min: 10, max: 200, step: 5, page: 'device', section: 'relay', level: 'advanced', when: (c) => c.relay, protected: true, def: 50 },
  { key: 'relaymaxfps', write: 'setrelaymaxfps', type: 'select', options: [0, 10, 15, 20, 25, 30], page: 'device', section: 'relay', level: 'advanced', when: (c) => c.relay, protected: true, def: 0 },
  { key: 'debugsyslogserver', write: 'setdebugsyslogserver', type: 'text', page: 'device', section: 'debug', level: 'advanced', protected: true, when: fw, def: '' },
  { key: 'debugsyslogport', write: 'setdebugsyslogport', type: 'number', min: 1, max: 65535, page: 'device', section: 'debug', level: 'advanced', protected: true, when: fw, def: 514 },
  { key: 'debugserial', write: 'setdebugserial', type: 'bool', page: 'device', section: 'debug', level: 'advanced', protected: true, when: fw, def: 0 },
  { key: 'debugsyslog', write: 'setdebugsyslog', type: 'bool', page: 'device', section: 'debug', level: 'advanced', protected: true, when: fw, def: 0 },
  { key: 'debugultra', write: 'setdebugultra', type: 'bool', page: 'device', section: 'debug', level: 'advanced', protected: true, when: fw, def: 0 },
  { key: 'dreamscreensupport', write: 'setdreamscreensupport', type: 'bool', page: 'device', section: 'dreamscreen', level: 'advanced', when: (c) => c.dreamscreen, def: 0 },
  { key: 'dreamscreenemulation', write: 'setdreamscreenemulation', type: 'bool', page: 'device', section: 'dreamscreen', level: 'advanced', when: (c) => c.dreamscreen, def: 0 },
  { key: 'dreamscreengroupid', write: 'setdreamscreengroup', type: 'number', min: 0, max: 255, page: 'device', section: 'dreamscreen', level: 'advanced', when: (c) => c.dreamscreen, def: 0 },
  { key: 'dreamscreenlowcolorsmoothing', write: 'setdreamscreencolorsmoothing', type: 'number', min: 0, max: 255, page: 'device', section: 'dreamscreen', level: 'advanced', when: (c) => c.dreamscreen, def: 0 },

  // Philips Hue (own page under Device)
  { key: 'huesupportenabled', write: 'sethuesupport', type: 'bool', page: 'hue', section: 'hue', level: 'easy', when: (c) => c.hue, def: 0 },
  { key: 'huebridgeip', write: 'sethuebridgeip', type: 'text', page: 'hue', section: 'hue', level: 'easy', when: (c) => c.hue, protected: true, def: '' },
  { key: 'hueubridgeuser', write: 'sethuebridgeuser', type: 'text', page: 'hue', section: 'hue-advanced', level: 'advanced', when: (c) => c.hue, protected: true, def: '' },
  { key: 'hueclientkey', write: 'sethuebridgeclientkey', type: 'text', page: 'hue', section: 'hue-advanced', level: 'advanced', when: (c) => c.hue, protected: true, writeOnly: true, def: '' },
  { key: 'huepreset', write: 'sethuepreset', via: 'preset', type: 'select', options: [1, 2, 3, PRESET_CUSTOM], page: 'hue', section: 'hue-advanced', level: 'advanced', when: (c) => c.hue, def: 2 },
  { key: 'hueframelength', write: 'sethueframelength', type: 'range', min: 20, max: 100, step: 5, page: 'hue', section: 'hue-advanced', level: 'advanced', when: (c) => c.hue, preset: 'huepreset', def: 28 },
  { key: 'huehandshaketimeout', write: 'sethuehandshaketimeout', type: 'range', min: 5, max: 60, step: 1, page: 'hue', section: 'hue-advanced', level: 'advanced', when: (c) => c.hue, preset: 'huepreset', def: 10 },

  // Govee lights the controller drives itself (firmware with Govee support). The lights are not parameters: /getgoveelights
  { key: 'goveesupportenabled', write: 'setgoveesupport', type: 'bool', page: 'govee', section: 'govee', level: 'easy', when: (c) => c.govee, def: 0 },
  { key: 'goveefps', write: 'setgoveefps', type: 'range', min: 5, max: 30, step: 1, page: 'govee', section: 'govee-advanced', level: 'advanced', when: (c) => c.govee, def: 25 },

  // Where the colours go (camera page on cameras, see pageFor). Value: MAC of the target, '' = this device drives the LEDs.
  { key: 'ambibackrelayto', write: 'setrelaytarget', type: 'text', page: 'tv', section: 'target', level: 'easy', when: (c) => c.relay, protected: true, def: '' },

  // Phone (app "AmbiBack Cam"): its own settings, read under the key and
  // written with set<key>. The firmware has none of them. The exposure range
  // comes from the phone's camera (minKey/maxKey, see resolveParam); the phone
  // leaves phoneexposure out when its camera has no exposure correction.
  // `def` is the value of a freshly installed app.
  // Brightness in percent; above 100 the phone boosts the colours (app 0.8 and later; older
  // phones only have brightness, 0..255).
  { key: 'phonebrightness', write: 'setphonebrightness', type: 'range', min: 10, max: 400, minKey: 'phonebrightnessmin', maxKey: 'phonebrightnessmax', step: 1, page: 'light', section: 'phone', level: 'easy', when: phone, def: 100, format: (v) => `${v} %`, boost: { from: 100, strong: 300 } },
  // Picture edge per side (app 0.9): top/bottom and left/right levels 1..5 like caminnerpreset,
  // which then reads 999 when they differ. Shown under the shared choice on the Light page.
  { key: 'phoneareahori', write: 'setphoneareahori', type: 'select', options: [1, 2, 3, 4, 5], page: 'light', section: 'phonearea', level: 'easy', when: phone, def: 3 },
  { key: 'phoneareavert', write: 'setphoneareavert', type: 'select', options: [1, 2, 3, 4, 5], page: 'light', section: 'phonearea', level: 'easy', when: phone, def: 3 },
  { key: 'phonesmoothing', write: 'setphonesmoothing', type: 'range', min: 0, max: 100, step: 1, page: 'light', section: 'phone', level: 'easy', when: phone, def: 30 },
  { key: 'phoneoffthreshold', write: 'setphoneoffthreshold', type: 'range', min: 5, max: 80, step: 1, page: 'camera', section: 'phone', level: 'easy', when: phone, def: 34 },
  { key: 'phonelockexposure', write: 'setphonelockexposure', type: 'bool', page: 'camera', section: 'phone', level: 'easy', when: phone, def: 1 },
  // The app sets the exposure itself from the TV picture only (app after 0.9); then the correction
  // and the lock above are not shown.
  { key: 'phonetvexposure', write: 'setphonetvexposure', type: 'bool', page: 'camera', section: 'phone', level: 'easy', when: phone, def: 0 },
  { key: 'phoneexposure', write: 'setphoneexposure', type: 'range', min: -12, max: 12, minKey: 'phoneexposuremin', maxKey: 'phoneexposuremax', step: 1, page: 'camera', section: 'phone', level: 'easy', when: phone, def: 0 },
  // Frames per second the camera is asked for at most; the top is the fastest rate of its camera.
  { key: 'phonemaxfps', write: 'setphonemaxfps', type: 'range', min: 10, max: 60, minKey: 'phonemaxfpsmin', maxKey: 'phonemaxfpsmax', step: 1, page: 'camera', section: 'phone', level: 'easy', when: phone, def: 30 },
  { key: 'phonefrontcamera', write: 'setphonefrontcamera', type: 'bool', page: 'camera', section: 'phone', level: 'easy', when: phone, def: 0 },
  // Lens and zoom (app 0.3): the phone sends phonewidelens only when its back has a wide-angle
  // camera of its own, phonezoom (tenths, 10 = 1.0x) with the range of the camera in use. The
  // phone converts the TV corners along with the picture.
  { key: 'phonewidelens', write: 'setphonewidelens', type: 'bool', page: 'camera', section: 'phone', level: 'easy', when: phone, def: 0 },
  { key: 'phonezoom', write: 'setphonezoom', type: 'range', min: 10, max: 80, minKey: 'phonezoommin', maxKey: 'phonezoommax', step: 1, page: 'camera', section: 'phone', level: 'easy', when: phone, def: 10, format: (v) => `${(v / 10).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}×` },
  { key: 'phoneautocorners', write: 'setphoneautocorners', type: 'bool', page: 'camera', section: 'phone', level: 'easy', when: phone, def: 0 },
  // Colours of the phone (app 0.2): saturation and warmth like on the Light page of the app,
  // the black level is used while phoneautoblack is off.
  { key: 'phonesaturation', write: 'setphonesaturation', type: 'range', min: 0, max: 200, step: 5, page: 'light', section: 'phonecolors', level: 'easy', when: phone, def: 100 },
  { key: 'phonewarmth', write: 'setphonewarmth', type: 'range', min: -50, max: 50, step: 5, page: 'light', section: 'phonecolors', level: 'easy', when: phone, def: 0 },
  { key: 'phoneautoblack', write: 'setphoneautoblack', type: 'bool', page: 'light', section: 'phonecolors', level: 'easy', when: phone, def: 0 },
  { key: 'phoneblacklevel', write: 'setphoneblacklevel', type: 'range', min: 0, max: 128, step: 1, page: 'light', section: 'phonecolors', level: 'easy', when: phone, def: 0 },
  { key: 'phonestartonopen', write: 'setphonestartonopen', type: 'bool', page: 'device', section: 'phone', level: 'easy', when: phone, def: 0 },
  { key: 'phoneautostart', write: 'setphoneautostart', type: 'bool', page: 'device', section: 'phone', level: 'easy', when: phone, def: 0 },
]

// Members of a preset group are overwritten by the firmware when the preset is
// not "custom" (999), also after a restart. Changing one switches the preset
// to custom first and keeps the group's other current values.
export const PRESET_GROUPS = {
  brightnesspreset: ['brightness', 'colorvaluegain'],
  colorpreset: ['colorboost', 'colorboostmin', 'colorboostthreshold'],
  motionpreset: ['framesmoothing', 'framelength', 'framedelay'],
  caminnerpreset: ['caminnerhori', 'caminnervert'],
  huepreset: ['hueframelength', 'huehandshaketimeout'],
}

const BY_KEY = new Map(PARAMS.map((p) => [p.key, p]))

export function paramDef(key) {
  return BY_KEY.get(key)
}

/** Clamp and snap a value to the parameter's range and step. */
export function clampParam(def, value) {
  let n = Number(value)
  if (!Number.isFinite(n)) n = def.def ?? def.min ?? 0
  if (def.type !== 'range') return n
  n = Math.min(def.max, Math.max(def.min, n))
  const step = def.step || 1
  return Math.round((n - def.min) / step) * step + def.min
}

/**
 * The parameter with the range of this device, for entries that name the
 * parameters holding it (minKey/maxKey), e.g. the exposure steps of a phone
 * camera. `read(key)` gives a device value. Without usable values the
 * entry's own min/max stay.
 */
export function resolveParam(def, read) {
  if (!def || (!def.minKey && !def.maxKey)) return def
  const num = (key, fallback) => {
    const raw = key ? read(key) : null
    const n = raw == null || raw === '' ? NaN : Number(raw)
    return Number.isFinite(n) ? n : fallback
  }
  const min = num(def.minKey, def.min)
  const max = num(def.maxKey, def.max)
  if (!(min < max) || (min === def.min && max === def.max)) return def
  return { ...def, min, max }
}

/** Parameters visible for a page, level and device. */
export function visibleParams({ page, section, advanced, caps, params }) {
  return PARAMS.filter((p) =>
    (!page || p.page === page) &&
    (!section || p.section === section) &&
    (advanced || p.level === 'easy') &&
    (!p.when || p.when(caps)) &&
    (!params || Object.prototype.hasOwnProperty.call(params, p.key)))
}

// LED modes (/setcolormode), see LED_MODE_* in the firmware's globalincludes.h.
export const MODE = { OFF: 0, VIDEO: 1, AMBIENT: 2, CAMERA: 3, RELAY: 4, DEMO: 5 }

/**
 * Modes the device offers.
 * Video: only devices without a camera receive a network picture.
 * Relay: Advanced only, when the device has relay parameters.
 * A phone only pauses (off) and resumes (camera) its light.
 */
export function availableModes(caps, advanced) {
  if (caps.phone) return [MODE.OFF, MODE.CAMERA]
  const list = [MODE.OFF]
  if (caps.camera) list.push(MODE.CAMERA)
  if (caps.ambient) list.push(MODE.AMBIENT)
  if (!caps.camera) list.push(MODE.VIDEO)
  list.push(MODE.DEMO)
  if (advanced && caps.relay) list.push(MODE.RELAY)
  return list
}

// Ambient scenes (setambientpreset). Colours are only a preview, not live LED data.
export const SCENES = [
  { value: 0, preview: null },
  { value: 1, preview: ['#330000', '#cc2200', '#ff6600', '#ffaa00'] },
  { value: 2, preview: ['#b30000', '#006622', '#b30000', '#006622'] },
  { value: 3, preview: ['#cc5500', '#662288', '#cc5500', '#8822aa'] },
  { value: 4, preview: ['#004466', '#0088aa', '#00aacc', '#006688'] },
  { value: 5, preview: ['#662233', '#cc5544', '#ff8866', '#ffaa88'] },
  { value: 6, preview: ['#004422', '#008866', '#2266aa', '#4488cc'] },
  { value: 7, preview: ['#442200', '#cc7722', '#ffaa44', '#cc8822'] },
  { value: 8, preview: ['#ff0000', '#ff8800', '#ffff00', '#00ff00', '#0088ff', '#8800ff'] },
  { value: 9, preview: ['#0a0a18', '#1a2540', '#4080cc', '#0a0a18'] },
  { value: 10, preview: ['#6ee7ff', '#7c3aed', '#22c55e', '#f59e0b'] },
  { value: 11, preview: ['#ff0066', '#00e5ff', '#7c00ff', '#facc15'] },
]

// Health scenes. `pulses`: shows the one-time notice before the first start.
export const HEALTH_SCENES = [
  { value: 12, pulses: true, preview: ['#000011', '#0000ff'] },
  { value: 13, pulses: true, preview: ['#110000', '#880000', '#ff0000', '#880000'] },
  { value: 14, pulses: true, preview: ['#110000', '#ff0000'] },
  { value: 15, pulses: false, preview: ['#550000', '#aa0000', '#ff0000', '#aa0000'] },
]

export const isHealthScene = (preset) => preset >= 12 && preset <= 15

// Colour swatches for the solid ambient colour.
export const SWATCHES = [
  { id: 'warm', hex: 'FFB46B' },
  { id: 'white', hex: 'FFFFFF' },
  { id: 'red', hex: 'FF0000' },
  { id: 'orange', hex: 'FF6A00' },
  { id: 'yellow', hex: 'FFD000' },
  { id: 'green', hex: '00E040' },
  { id: 'cyan', hex: '00D8FF' },
  { id: 'blue', hex: '0040FF' },
  { id: 'purple', hex: '8A00FF' },
  { id: 'pink', hex: 'FF2A8A' },
]

// LED start corner and direction (setdirection 1-8, see the legacy LED setup).
// corner: 'tl' | 'tr' | 'br' | 'bl'; cw: clockwise.
const DIRS = { 1: ['br', false], 2: ['tr', false], 3: ['tl', false], 4: ['bl', false], 5: ['tr', true], 6: ['tl', true], 7: ['bl', true], 8: ['br', true] }

export function decodeDirection(value) {
  const d = DIRS[Number(value)] || DIRS[1]
  return { corner: d[0], cw: d[1] }
}

export function encodeDirection(corner, cw) {
  const hit = Object.entries(DIRS).find(([, d]) => d[0] === corner && d[1] === cw)
  return hit ? Number(hit[0]) : 1
}

// Camera corner points: /setcamerapoint point 1-4 = TL, TR, BL, BR;
// /getparamatersasjson camerapoint keys 0-3 in the same order. Values in % of the picture.
export const CORNERS = ['tl', 'tr', 'bl', 'br']

export function readCorners(params) {
  const cp = params && params.camerapoint
  if (!cp || typeof cp !== 'object') return null
  const out = {}
  for (let i = 0; i < 4; i++) {
    const p = cp[i] ?? cp[String(i)]
    if (!p) return null
    out[CORNERS[i]] = { x: Number(p.x), y: Number(p.y) }
  }
  return out
}

// Advanced groups on the TV page, in order. 'warn': legacy "DO NOT TOUCH" groups.
export const CAMERA_SECTIONS = [
  { id: 'cam-area' },
  { id: 'cam-smooth' },
  { id: 'cam-color' },
  { id: 'cam-exposure' },
  { id: 'cam-black' },
  { id: 'cam-developer', warn: true },
  { id: 'cam-expert', warn: true },
]

// Depth of the analysed band from the screen edge per caminnerpreset level of a
// phone (app AmbiBack Cam): top and bottom as a share of the TV picture height,
// left and right as the same share of its width (like the firmware's
// caminnerhori/caminnervert), so the side bands are wider on a 16:9 TV.
export const PHONE_INNER_DEPTH = { 1: 0.08, 2: 0.12, 3: 0.2, 4: 0.26, 5: 0.33 }

/**
 * The analysed band at the screen edge as { x, y } fractions (depth of the
 * left/right and top/bottom band), or null when the device does not say.
 * A phone reports the levels (phoneareahori top/bottom, phoneareavert
 * left/right; older apps only the shared caminnerpreset), the firmware the depths:
 * caminnervert is the width of the left and right sectors, caminnerhori the
 * height of the top and bottom ones (camprocessor.cpp).
 */
export function analysedArea(params, phoneDevice) {
  if (!params) return null
  if (phoneDevice) {
    const shared = PHONE_INNER_DEPTH[String(params.caminnerpreset)]
    const top = PHONE_INNER_DEPTH[String(params.phoneareahori)] || shared
    const side = PHONE_INNER_DEPTH[String(params.phoneareavert)] || shared
    return top && side ? { x: side, y: top } : null
  }
  const x = Number(params.caminnervert)
  const y = Number(params.caminnerhori)
  if (params.caminnervert == null || params.caminnerhori == null || !(x > 0) || !(y > 0)) return null
  return { x: Math.min(x, 0.5), y: Math.min(y, 0.5) }
}

/** Value shown for a parameter (scaled values such as 0.15 -> 15). */
export function toShown(def, raw) {
  if (raw == null || raw === '') return raw
  return def && def.scale ? Math.round(Number(raw) * def.scale) : raw
}

// "Reset to standard" per group: only where the firmware's own defaults are
// known (eepromhelper.cpp). A preset entry lets the firmware set its members.
export const RESETS = {
  'light:brightness': [['preset', 'brightnesspreset', 3]],
  'light:colors': [['preset', 'colorpreset', 1], ['param', 'colorboostbalance', 50], ['param', 'colorboostred', 100], ['param', 'colorboostgreen', 100], ['param', 'colorboostblue', 100]],
  'light:motion': [['preset', 'motionpreset', 2]],
  'light:ambient': [['param', 'ambientspeed', 5], ['param', 'ambientintensity', 80], ['param', 'ambienthealthintensity', 80]],
  'tv:cam-area': [['preset', 'caminnerpreset', 3]],
  'hue:advanced': [['preset', 'huepreset', 2]],
  'govee:advanced': [['param', 'goveefps', 25]],
}
