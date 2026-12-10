import { Link } from 'react-router-dom';
import './BrandLogo.css';

interface BrandLogoProps {
  href?: string;
  className?: string;
  variant?: 'default' | 'cinematic';
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}

export default function BrandLogo({ href = '/', className = '', variant = 'default', onClick }: BrandLogoProps) {
  const classes = `brand-logo${variant === 'cinematic' ? ' brand-logo--cinematic' : ''}${className ? ` ${className}` : ''}`;
  const content = (
    <>
      <img
        src="/logo.png"
        alt=""
        width={34}
        height={34}
        className="brand-logo-mark"
      />
      <span className="brand-logo-text">
        Influencer<span className="brand-logo-match">Match</span>
      </span>
    </>
  );

  if (href.startsWith('/') && !href.startsWith('/#')) {
    return (
      <Link to={href} className={classes} aria-label="InfluencerMatch" onClick={onClick}>
        {content}
      </Link>
    );
  }

  return (
    <a href={href} className={classes} aria-label="InfluencerMatch" onClick={onClick}>
      {content}
    </a>
  );
}
