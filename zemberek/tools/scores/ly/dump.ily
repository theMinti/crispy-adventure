%% ZEMBEREK: LilyPond olay dökücü (özgün). \midi çıktısındaki her Voice'a takılır;
%% nota/bağ/artikülasyon/dinamik olaylarını sekmeyle ayrılmış satırlara yazar.
%% Satır: staff voice t grace tür a b c d
%% t ve süreler tam nota kesri (1 = birlik).
#(use-modules (ice-9 format) (srfi srfi-1))
#(define dump-port (open-output-file (or (getenv "ZDUMP") "dump.tsv")))
#(define dump-voice-n 0)

#(define (dump-mom m) (if (ly:moment? m) (ly:moment-main m) 0))

#(define (dump-art-name ev)
   (let ((cls (ly:event-property ev 'class)))
     (cond
      ((memq 'tremolo-event cls) (format #f "trem~a" (ly:event-property ev 'tremolo-type 0)))
      ((memq 'tie-event cls) "tie")
      ((memq 'text-script-event cls)
       (format #f "txt:~a" (let ((x (ly:event-property ev 'text))) (if (markup? x) (markup->string x) "?"))))
      ((memq 'articulation-event cls) (format #f "art:~a" (ly:event-property ev 'articulation-type)))
      (else #f))))

dumpPerformer =
#(lambda (ctx)
   (let* ((vid (begin (set! dump-voice-n (1+ dump-voice-n)) dump-voice-n)))
     (define (staff)
       (let loop ((c ctx))
         (cond ((not (ly:context? c)) "?")
               ((memq (ly:context-name c) '(Staff DrumStaff RhythmicStaff)) (ly:context-id c))
               (else (loop (ly:context-parent c))))))
     (define (out kind . args)
       (let ((now (ly:context-current-moment ctx)))
         (format dump-port "~a\t~a\t~a\t~a\t~a" (staff) vid (ly:moment-main now) (ly:moment-grace now) kind)
         (for-each (lambda (a) (format dump-port "\t~a" a)) args)
         (newline dump-port)))
     (define (span name) (lambda (tr ev) (out "span" name (ly:event-property ev 'span-direction))))
     (define (art tr ev) (let ((n (dump-art-name ev))) (if n (out "art" n))))
     (make-performer
      (listeners
       ((note-event tr ev)
        (let* ((p (ly:event-property ev 'pitch))
               (tp (ly:context-property ctx 'instrumentTransposition))
               (d (ly:event-property ev 'duration))
               (len (ly:event-property ev 'length))
               (dt (ly:event-property ev 'drum-type))
               (arts (filter-map dump-art-name (ly:event-property ev 'articulations '())))
               (semi (if (ly:pitch? p)
                         (+ 60 (* 2 (ly:pitch-tones (if (ly:pitch? tp) (ly:pitch-transpose p tp) p))))
                         0)))
          (out "note" semi (if (ly:moment? len) (ly:moment-main len) 0)
               (if (ly:duration? d) (* (expt 2 (- (ly:duration-log d))) (- 2 (expt 2 (- (ly:duration-dot-count d))))) 0)
               (string-join (append (if (symbol? dt) (list (format #f "drum:~a" dt)) '()) arts) "|"))))
       ((articulation-event tr ev) (art tr ev))
       ((tremolo-event tr ev) (art tr ev))
       ((tie-event tr ev) (art tr ev))
       ((text-script-event tr ev) (art tr ev))
       ((absolute-dynamic-event tr ev) (out "dyn" (ly:event-property ev 'text)))
       ((crescendo-event tr ev) ((span "cresc") tr ev))
       ((decrescendo-event tr ev) ((span "decresc") tr ev))
       ((slur-event tr ev) ((span "slur") tr ev))
       ((phrasing-slur-event tr ev) ((span "phrase") tr ev))
       ((trill-span-event tr ev) ((span "trill") tr ev))))))

%% \repeat tremolo N { a } / { a b } → tek uzun akor + tremolo işareti
%% (iki notalıda notaların ikisi de uzun çalar, aynı anda başlar)
#(define (dump-plain-dur len)
   (or (any (lambda (p) (let ((d (ly:make-duration (car p) (cdr p)))) (and (equal? (ly:duration-length d) len) d)))
            '((0 . 0) (1 . 0) (2 . 0) (3 . 0) (0 . 1) (1 . 1) (2 . 1) (3 . 1) (1 . 2) (2 . 2)))
       (make-duration-of-length len)))
#(define (dump-fold-tremolo m)
   (music-map
    (lambda (x)
      (if (eq? (ly:music-property x 'name) 'TremoloRepeatedMusic)
          (let* ((n (ly:music-property x 'repeat-count))
                 (e (ly:music-property x 'element))
                 (len (ly:music-length x))
                 (notes (extract-named-music e 'NoteEvent))
                 (others (append (extract-named-music e 'AbsoluteDynamicEvent)
                                 (extract-named-music e 'CrescendoEvent)
                                 (extract-named-music e 'DecrescendoEvent)))
                 (one (/ (ly:moment-main len) n))
                 (den (if (> (length (extract-named-music e 'EventChord)) 0) one one)))
            (for-each (lambda (nt)
                        (ly:music-set-property! nt 'articulations '())
                        (ly:music-set-property! nt 'duration (dump-plain-dur len)))
                      notes)
            (make-music 'EventChord 'elements
                        (append notes others
                                (list (make-music 'TremoloEvent 'tremolo-type
                                                  (inexact->exact (round (/ 1 one))))))))
          x))
    m))
foldTremolo = #(define-music-function (m) (ly:music?) (dump-fold-tremolo m))

dumpMidi = \midi {
  \context { \Voice \consists #dumpPerformer }
  \context { \DrumVoice \consists #dumpPerformer }
  \context { \CueVoice \consists #dumpPerformer }
}
