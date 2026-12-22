# Camera Lab

Open Camera Lab from the ChakraECE home page, or visit camera.html on the same origin.

## Run the branch locally

    git clone -b feature/camera-lab https://github.com/p-vinay22/ChakraECE.git
    cd ChakraECE
    python3 -m http.server 8000 --bind 127.0.0.1
    # Open http://localhost:8000/camera.html
    
Use **Try sample** to try each mode without camera permission. A real camera requires a top-level secure context (HTTPS or localhost). Open this page in Chrome, tap **Start camera**, and allow camera permission. Front/rear switching and torch depend on browser and hardware support. **Freeze** pauses the preview, not the hardware; tap **Stop** to release it. Leaving the page also stops the camera. PNG export saves the processed view locally. No frames are uploaded and no microphone is requested.

Night boost is a visible-light effect, not infrared night vision. The thermal-style palette maps visible brightness, not heat or temperature. Motion highlights changes between frames, including movement of the camera itself. Processing is limited to about 15 frames per second with selectable resolution to reduce CPU use.

Run `node --test camera.test.mjs` to check the pixel filters. The main branch and live site are not changed by this branch.
