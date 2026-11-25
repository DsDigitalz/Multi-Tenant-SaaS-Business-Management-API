import { Request, Response, NextFunction } from 'express';
import { MemberService } from './member.service';
import { ApiResponseBuilder } from '../../utils/api-response';

export class MemberController {
  public static async list(req: Request, res: Response, next: NextFunction) {
    try {
      const { members, total, page, limit } = await MemberService.listMembers(req.query);
      return res.status(200).json(ApiResponseBuilder.paginated(members, page, limit, total));
    } catch (err) {
      next(err);
    }
  }

  public static async invite(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await MemberService.inviteMember(req.body);
      return res.status(201).json(ApiResponseBuilder.success(result, 'Member invitation dispatched'));
    } catch (err) {
      next(err);
    }
  }

  public static async acceptInvite(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await MemberService.acceptInvitation(req.body);
      return res.status(200).json(ApiResponseBuilder.success(result, 'Invitation accepted successfully'));
    } catch (err) {
      next(err);
    }
  }

  public static async update(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await MemberService.updateMember(req.params.id, req.body);
      return res.status(200).json(ApiResponseBuilder.success(result, 'Member updated successfully'));
    } catch (err) {
      next(err);
    }
  }

  public static async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await MemberService.removeMember(req.params.id);
      return res.status(200).json(ApiResponseBuilder.success(result, 'Member removed successfully'));
    } catch (err) {
      next(err);
    }
  }
}
