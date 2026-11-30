#!/usr/bin/perl
# build-data.pl — הופך את קובצי ה־TSV שב־data/ לקובץ הנתונים data/trip.js
#
#   data/stops.tsv    id <TAB> שעה <TAB> כותרת <TAB> טקסט <TAB> חיפוש במפות
#   data/photos.tsv   id <TAB> תחנה <TAB> כיתוב <TAB> alt
#
# התמונות עצמן יושבות ב־photos/full (1600px) וב־photos/thumb (520px).
# כל תמונה מקבלת אוטומטית מידות ו"פלייסהולדר" מטושטש (lqip) כדי שהגלריה תיטען חלק.
#
# שימוש:  perl tools/build-data.pl
# דרוש:  ImageMagick (פקודת convert)

use strict;
use warnings;
use utf8;
use Encode qw(decode encode);
use MIME::Base64 qw(encode_base64);

binmode STDOUT, ':encoding(UTF-8)';

my $root = $0;
$root =~ s{/?tools/build-data\.pl$}{};
$root = '.' if $root eq '';

my $IM = $ENV{IM_CMD} || 'convert';

# ---------- הגדרות האתר ----------
my %cfg = (
    title     => 'יום בירושלים',
    kicker    => 'טיול שנתי · כיתה ה׳',
    lede      => 'משכנות שאננים, טחנת הרוח של מונטיפיורי, תצפית להר הזיתים — ואחר כך סמטאות הרובע היהודי. מסלול של יום אחד, עם כל התמונות בדרך.',
    place     => 'ירושלים',
    dateISO   => '2026-11-29',
    dateLabel => 'יום ראשון, 29 בנובמבר 2026',
    heroPhoto => '120522',
    mapImage  => 'assets/map.jpg',
    mapWidth  => 1240,
    mapHeight => 1007,
    mapBBox   => [35.2210, 31.7688, 35.2352, 31.7786],   # west, south, east, north
);

# ---------- קלט ----------
sub rows {
    my ($file) = @_;
    open(my $fh, '<:encoding(UTF-8)', "$root/data/$file") or die "cannot open data/$file: $!";
    my @rows;
    while (my $line = <$fh>) {
        chomp $line;
        next if $line =~ /^\s*$/ || $line =~ /^#/;
        my @c = split /\t/, $line, -1;
        s/^\s+|\s+$//g for @c;
        push @rows, \@c;
    }
    close $fh;
    return @rows;
}

my @stops  = rows('stops.tsv');
my @photos = rows('photos.tsv');

# ---------- עזרים ----------
sub js {
    my ($s) = @_;
    $s = '' unless defined $s;
    $s =~ s/\\/\\\\/g;
    $s =~ s/"/\\"/g;
    $s =~ s/\n/\\n/g;
    $s =~ s/\r//g;
    return '"' . $s . '"';
}

sub dims {
    my ($file) = @_;
    open(my $fh, '<:raw', $file) or return (0, 0);
    local $/;
    my $d = <$fh>;
    close $fh;
    my $i = 2;
    while ($i < length($d) - 9) {
        last unless substr($d, $i, 1) eq "\xff";
        my $m = ord(substr($d, $i + 1, 1));
        last if $m == 0xD9 || $m == 0xDA;
        my $len = unpack('n', substr($d, $i + 2, 2));
        if ($m >= 0xC0 && $m <= 0xCF && $m != 0xC4 && $m != 0xC8 && $m != 0xCC) {
            my $h = unpack('n', substr($d, $i + 5, 2));
            my $w = unpack('n', substr($d, $i + 7, 2));
            return ($w, $h);
        }
        $i += 2 + $len;
    }
    return (0, 0);
}

sub lqip {
    my ($file) = @_;
    my $bin = `$IM "$file" -resize 24x -strip -quality 45 jpg:- 2>/dev/null`;
    return '' unless defined $bin && length $bin;
    return 'data:image/jpeg;base64,' . encode_base64($bin, '');
}

sub urlq {
    my ($s) = @_;
    utf8::encode($s);
    $s =~ s/([^A-Za-z0-9\-_.~])/sprintf('%%%02X', ord($1))/ge;
    return $s;
}

# ---------- פלט ----------
my @photo_js;
for my $p (@photos) {
    my ($id, $stop, $caption, $alt) = @$p;
    next unless defined $id && length $id;
    my $full  = "photos/full/$id.jpg";
    my $thumb = "photos/thumb/$id.jpg";
    unless (-e "$root/$full") { warn "missing $full\n"; next; }
    my ($w, $h) = dims("$root/$full");
    my $orient = ($h > $w) ? 'p' : 'l';
    my $lq = lqip("$root/$full");

    push @photo_js, join(",\n",
        "    { id: " . js($id),
        "      stop: " . js($stop // ''),
        "      full: " . js($full),
        "      thumb: " . js($thumb),
        "      w: $w, h: $h, orient: " . js($orient),
        "      caption: " . js($caption // ''),
        "      alt: " . js($alt // $caption // ''),
        "      lqip: " . js($lq) . " }"
    );
}

my @stop_js;
for my $s (@stops) {
    my ($id, $time, $title, $text, $map, $kind, $lat, $lon, $approx) = @$s;
    next unless defined $id && length $id;
    my $count = grep { ($_->[1] // '') eq $id } @photos;
    my $geo = (defined $lat && $lat =~ /^-?\d+(\.\d+)?$/ && defined $lon && $lon =~ /^-?\d+(\.\d+)?$/)
        ? "lat: $lat, lon: $lon, approx: " . ($approx ? 'true' : 'false')
        : 'lat: null, lon: null, approx: false';
    push @stop_js, join(",\n",
        "    { id: " . js($id),
        "      time: " . js($time),
        "      title: " . js($title),
        "      text: " . js($text),
        "      count: $count",
        "      kind: " . js($kind // 'stop'),
        "      $geo",
        "      map: " . (length($map // '') ? js('https://www.google.com/maps/search/?api=1&query=' . urlq($map)) : 'null') . " }"
    );
}

my @now = localtime;
my $updated = sprintf('%02d.%02d.%04d', $now[3], $now[4] + 1, $now[5] + 1900);

# מסלול ההליכה (polyline מקודד מ־OSRM) — אופציונלי
my $route = '';
if (-e "$root/data/route.poly") {
    open(my $rf, '<', "$root/data/route.poly") or die $!;
    local $/;
    $route = <$rf>;
    close $rf;
    $route =~ s/\s+//g;
}

my $out = <<"JS";
/* ============================================================
   data/trip.js — נוצר אוטומטית. לא לערוך ביד.
   מקור: data/stops.tsv + data/photos.tsv  →  perl tools/build-data.pl
   ============================================================ */
window.TRIP = {
  title: @{[ js($cfg{title}) ]},
  kicker: @{[ js($cfg{kicker}) ]},
  lede: @{[ js($cfg{lede}) ]},
  place: @{[ js($cfg{place}) ]},
  dateISO: @{[ js($cfg{dateISO}) ]},
  dateLabel: @{[ js($cfg{dateLabel}) ]},
  heroPhoto: @{[ js($cfg{heroPhoto}) ]},
  route: @{[ js($route) ]},
  map: {
    image: @{[ js($cfg{mapImage}) ]},
    width: $cfg{mapWidth},
    height: $cfg{mapHeight},
    bbox: [@{[ join(', ', @{ $cfg{mapBBox} }) ]}],
  },
  updated: @{[ js($updated) ]},
  stops: [
@{[ join(",\n", @stop_js) ]}
  ],
  photos: [
@{[ join(",\n", @photo_js) ]}
  ]
};
JS

open(my $ofh, '>:encoding(UTF-8)', "$root/data/trip.js") or die $!;
print $ofh $out;
close $ofh;

printf "data/trip.js: %d stops, %d photos\n", scalar(@stop_js), scalar(@photo_js);
