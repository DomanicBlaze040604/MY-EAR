package in.myear.wear;

import static org.junit.Assert.*;
import org.junit.Test;

public class ChecksTest {
    @Test public void levelRequiresSustainedSoundAndCooldown() {
        Checks c = new Checks();
        assertEquals(-6.02, Checks.level(new short[]{16384, -16384}, 2), .01);
        assertTrue(Checks.level(new short[1600], 1600) < -80);
        assertFalse(c.loud(-10, -25, 0));
        assertFalse(c.loud(-40, -25, 100));
        assertFalse(c.loud(-12, -25, 200));
        assertTrue(c.loud(-12, -25, 300));
        assertFalse(c.loud(-12, -25, 400));
        assertFalse(c.loud(-12, -25, 500));
        assertTrue(c.loud(-12, -25, 5300));
    }

    @Test public void requiresDropImpactThenStillness() {
        Checks c = new Checks();
        assertFalse(c.sample(4, 0));
        assertFalse(c.sample(.2, 100));
        assertFalse(c.sample(4, 1500));
        assertFalse(c.sample(1, 1600));
        assertFalse(c.sample(1, 4500));
        assertFalse(c.sample(.25, 5000));
        assertFalse(c.sample(3, 5300));
        assertFalse(c.sample(1, 5500));
        assertFalse(c.sample(1.3, 6600));
        assertFalse(c.sample(1, 7000));
        assertFalse(c.sample(.99, 9400));
        assertTrue(c.sample(1, 9500));
        assertFalse(c.sample(1, 12100));
    }
}
