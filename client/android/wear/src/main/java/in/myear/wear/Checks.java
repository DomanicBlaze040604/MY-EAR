package in.myear.wear;

final class Checks {
    private long quietSince = -1, drop = -1, impact = -1, lastBuzz = -5000;
    private int loudWindows;

    // Relative full-scale samples. Device gain prevents conversion to ambient dB SPL.
    static double level(short[] pcm, int size) {
        double sum = 0;
        for (int i = 0; i < size; i++) sum += (double) pcm[i] * pcm[i];
        return 20 * Math.log10(Math.max(1, Math.sqrt(sum / Math.max(1, size))) / 32768);
    }

    boolean loud(double db, int threshold, long now) {
        loudWindows = db >= threshold ? loudWindows + 1 : 0;
        if (loudWindows < 2 || now - lastBuzz < 5000) return false;
        lastBuzz = now;
        loudWindows = 0;
        return true;
    }

    // Experimental motion prompt only. Never contacts another person.
    boolean sample(double g, long ms) {
        if (impact >= 0) {
            if (ms - impact > 6500) {
                impact = quietSince = -1;
            } else if (Math.abs(g - 1) > .12) {
                quietSince = -1;
            } else if (quietSince < 0) {
                quietSince = ms;
            } else if (ms - quietSince >= 2500) {
                impact = quietSince = -1;
                return true;
            }
        } else if (g < .45) {
            drop = ms;
        } else if (drop >= 0 && ms - drop <= 950 && g > 2.6) {
            impact = ms;
            drop = -1;
        }
        return false;
    }
}
