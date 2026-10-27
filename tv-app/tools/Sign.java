import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;

import java.io.File;
import java.io.FileInputStream;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.Collections;

/** Usage: Sign <keystore.p12> <password> <in.apk> <out.apk> — signs (v2) and verifies. */
public class Sign {
    public static void main(String[] args) throws Exception {
        KeyStore ks = KeyStore.getInstance("PKCS12");
        try (FileInputStream in = new FileInputStream(args[0])) {
            ks.load(in, args[1].toCharArray());
        }
        String alias = ks.aliases().nextElement();
        PrivateKey key = (PrivateKey) ks.getKey(alias, args[1].toCharArray());
        X509Certificate cert = (X509Certificate) ks.getCertificate(alias);

        ApkSigner.SignerConfig signer =
            new ApkSigner.SignerConfig.Builder("BUTACA", key, Collections.singletonList(cert)).build();
        new ApkSigner.Builder(Collections.singletonList(signer))
            .setInputApk(new File(args[2]))
            .setOutputApk(new File(args[3]))
            .setMinSdkVersion(24) // Android 7+: APK Signature Scheme v2 only
            .setV1SigningEnabled(false)
            .setV2SigningEnabled(true)
            .setCreatedBy("butaca")
            .build()
            .sign();

        ApkVerifier.Result result = new ApkVerifier.Builder(new File(args[3])).build().verify();
        if (!result.isVerified()) {
            System.err.println("Verification failed: " + result.getErrors());
            System.exit(1);
        }
        System.out.println("Signed and verified (v1=" + result.isVerifiedUsingV1Scheme()
            + ", v2=" + result.isVerifiedUsingV2Scheme() + ")");
    }
}
