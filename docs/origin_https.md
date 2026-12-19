# HTTPS to the Elastic Beanstalk origin

The existing ACM wildcard certificate remains on CloudFront. A separate
Let's Encrypt certificate protects the connection from CloudFront to the
Amazon Linux 2023 instance. No additional load balancer is needed. The
certificate and private key are generated and stored on the instance,
never committed to the repository.

## Before deployment

- Configure the origin hostname in DNS as a CNAME to the Elastic Beanstalk
  environment (not to CloudFront).
- Use the existing instance role to authorize the Certbot DNS plugin
  following its documentation; scope DNS record changes to the single
  ACME challenge TXT record in the relevant hosted zone.
- Verify the security group's weighted rule quota before adding the
  CloudFront-managed origin-facing prefix list.
- Review the Let's Encrypt Subscriber Agreement:
  https://letsencrypt.org/repository/. The hook uses noninteractive
  registration without an email address. Monitor expiry and renewal.
- Keep the existing CloudFront origin protocol set to HTTP while
  deploying the HTTPS listener.

## Validate on the instance before cutover

```sh
sudo nginx -t
sudo systemctl status certbot-renew.timer --no-pager
sudo certbot certificates
curl --fail --silent --show-error --resolve origin.luismercado.com:443:127.0.0.1 \
  -H 'Host: luismercado.com' https://origin.luismercado.com/ -o /dev/null
sudo certbot renew --dry-run
```

Check the certificate chain and existing public site. Then set CloudFront
to the new origin hostname and HTTPS-only with TLS 1.2, keeping all viewer
Host, cookie and header forwarding and the disabled cache policy.
Wait for deployment and verify the existing website. If the cutover fails,
restore the old origin hostname and HTTP-only policy.

Before enabling authenticated routes, review direct-origin access and
ensure plaintext HTTP cannot reach those routes. Review protected logging
and WAF rate limits separately.
