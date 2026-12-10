Remove the student ID from PDFs and talk videos before they go into public/apps.
Needs PyMuPDF, Pillow, tesseract and ffmpeg. Set STUDENT_ID in the shell (never commit it).

    STUDENT_ID=... python redact_pdf.py in.pdf out.pdf [in2.pdf out2.pdf ...]
    STUDENT_ID=... python scan_video.py talk.mp4 name 2          # writes hits_name.json
    STUDENT_ID=... python redact_video.py talk.mp4 name 2 out.mp4 720 28

Vector text is removed by search; image pages and video frames by OCR, then painted
with the background colour. Check the output by eye, and look for other people's data
(names, classmates' student numbers) yourself: these scripts only know your ID.
