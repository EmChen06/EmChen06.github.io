<!-- HOW THIS WORKS -->
<!-- Write under each heading. Lines in these arrow brackets are notes to you and never show on the site. -->
<!-- Leave a blank line between paragraphs. Start a line with "- " for a point. **bold**, *italic* and [a link](https://example.com) work too. -->
<!-- Photos: put the file in writing/photos, then add a line like this:  ![your caption](photos/my-photo.jpg) -->
<!-- A photo on its own line goes in a row under the text, in the order you list them. MP4 clips work too, and play silently on a loop. -->
<!-- A photo in the middle of a sentence shows as a small emoji. -->
<!-- Text between a "# Name" and its first "##" heading is the short description under the title. -->
<!-- You can rename, add or remove the "##" headings. One with nothing under it doesn't show. Keep the "# Name" lines as they are. -->
<!-- A project with no text keeps the points on the site now. Once you write anything for it, your text replaces all of them. -->
<!-- When you're done: save, then tell Claude, or run  py build.py  and refresh. -->

# StillPoint

<!-- for the description under the title-->
A wrist-worn sleep and recovery band that measures what wearables actually measure: light through skin.

## What inspired it
<!-- a few sentences -->
I honestly like looking at my own data, which may be off putting to some people. I recently got an [insert unnamed fitness wristband], and I've been looking at my step count, heart rate, and sleep score all the time. It shows me a timeline of my day and helps me recount things like when my heart rate spiked cause I was eating good food ![grinning reaction face](photos/reaction1.jpg) So because of that, I'm making **a wearable that tracks data in your sleep** - heart rate, hrv, temperature, and movement.

## What I'm doing
<!-- casual points, each starting with "- " -->
- Writing **Zephyr device driver in C** for the MAX30102 optical heart-rate sensor
- Brought up **MAX30102 and TMP117 sensors** on I2C bus, debugging with the Zephyr I2C shell
- Prototyping **BLE notifications** to a phone

<!-- Photo ideas: the band on your wrist, the sensor on a breadboard, a raw PPG waveform -->


# S-KBD67

<!-- for the description under the title-->
A Nerf-gun controller for your favourite FPS games.

## What inspired it
It was 12am, hours after Hack The North had already started, and our group could not think of what to make. We went on a walk and started talking about Valorant, and that got us thinking: *What if we could shoot with a Nerf gun?* About 30 hours later, we were showing it off **on the HTN stage as finalists!**  

## What we did
- Wrote **ESP32 firmware in C** to read an MPU6050 over I2C + joystick over ADC
- Port the sensor data **over Wi-Fi** to a Python app that turns it into a mouse and keyboard
- **Move, Shoot, and Reload** all on the Nerf gun!

<!-- Photo idea: your team at Hack the North -->
![THIS is epic](photos/blaster-playing.jpg)
![Playing with the controller](photos/blaster-demo.mp4)


# SpeakEasy

## What inspired it
People affected by ALS often lose mobility, making it hard for them to communicate with loved ones and caregivers, a problem especially prevalent in later stages. With that in mind, we wanted to make a **reliable communication device that doesn't require force to use**, eventually making a morse code communicator with capacitive sensor.

## What we did
- Programmed an STM32 in C with HAL to read **capacitive touch**
- Linked 2 microcontrollers **over UART**

<!-- Photo ideas: the touch pad in use, both devices side by side, the circuit up close -->


# AnyPen

<!-- for the description under the title-->
Turn *ANYTHING* into a digital writing tool

## What inspired it
Not everyone can afford a tablet to write their notes. If we add a teensy weensy bit of hardware, you can use anything as a digital stylus, even a spoon. This was my first hackathon and first time making a hardware project, and somehow we won **Best Hardware Hack at Hack the Hill!**
Fun Fact: we made sourdough bread in the middle of this

## What we did
- Used a RaspberryPi, PiCamera, and **depth sensor** to figure out our position
- PiCamera and OpenCV used for **path detection** to write notes

<!-- Photo ideas: handwriting next to its digital copy, your team at Hack the Hill -->
![Our hardware on a spoon, writing to the laptop](photos/anypen-writing.jpg)


# Gym Scroller

<!-- for the description under the title-->
We all got ONE MORE REP in us, especially when you can watch reels at the same time.

## What inspired it
We needed a way to motivate ourselves at the gym. When you don't have a gym buddy shouting at you for "just one more," there really isn't a reason to finish that last rep. So why not solve this issue by **scrolling reels**? Oh yea and if you don't finish the last rep, it plays an unskippable ad.

## What we did
- An ESP8266 and an MPU6050 motion sensor sit on a wristband and **track each rep**.
- Every rep scrolls to the **next reel**, so the feed becomes the reason to do one more.
- When you pause on any rep, it starts playing an **unskippable ad** that only goes away when you finish the rep

